using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace LiteVideoWallpaper
{
    /// <summary>
    /// Direct DXVA Zero-Copy Loop Engine:
    /// Hardware DXVA IMFSourceReader -> 5-Slot NV12 GPU Ring Buffer -> ID3D11VideoProcessor -> Single IDXGISwapChain1 (DComp).
    /// Eliminates IMFMediaEngine black-box buffering, dual-decoder overhead, and DComp visual-swap hitches.
    /// </summary>
    internal sealed class DirectDxvaPlayer : IDisposable
    {
        private const int RingCapacity = 5;

        // DXGI / D3D11 constants
        private const uint DXGI_FORMAT_UNKNOWN = 0;
        private const uint DXGI_FORMAT_B8G8R8A8_UNORM = 87;
        private const uint DXGI_FORMAT_NV12 = 103;
        private const uint DXGI_USAGE_RENDER_TARGET_OUTPUT = 0x20;
        private const uint DXGI_SCALING_STRETCH = 0;
        private const uint DXGI_SWAP_EFFECT_FLIP_DISCARD = 4;
        private const uint DXGI_ALPHA_MODE_PREMULTIPLIED = 1;
        private const uint DXGI_ALPHA_MODE_IGNORE = 3;

        private const uint D3D11_USAGE_DEFAULT = 0;
        private const uint D3D11_USAGE_STAGING = 3;
        private const uint D3D11_BIND_SHADER_RESOURCE = 0x8;
        private const uint D3D11_BIND_DECODER = 0x200;
        private const uint D3D11_CPU_ACCESS_READ = 0x20000;
        private const uint D3D11_MAP_READ = 1;

        private const uint D3D11_VPIV_DIMENSION_TEXTURE2D = 1;
        private const uint D3D11_VPOV_DIMENSION_TEXTURE2D = 1;

        // Media Foundation stream & flag constants
        private const uint MF_SOURCE_READER_ALL_STREAMS = 0xFFFFFFFE;
        private const uint MF_SOURCE_READER_FIRST_VIDEO_STREAM = 0xFFFFFFFC;
        private const uint MF_SOURCE_READER_MEDIASOURCE = 0xFFFFFFFF;

        private const uint MF_SOURCE_READERF_ERROR = 0x00000001;
        private const uint MF_SOURCE_READERF_ENDOFSTREAM = 0x00000002;
        private const uint MF_SOURCE_READERF_CURRENTMEDIATYPECHANGED = 0x00000020;

        private const uint MFVideoTransferMatrix_BT709 = 1;
        private const uint MFVideoTransferMatrix_BT601 = 2;
        private const uint MFNominalRange_0_255 = 1;
        private const uint MFNominalRange_16_235 = 2;

        // Win32 High-Resolution Waitable Timer constants
        private const uint CREATE_WAITABLE_TIMER_HIGH_RESOLUTION = 0x00000002;
        private const uint TIMER_ALL_ACCESS = 0x001F0003;
        private const uint WAIT_OBJECT_0 = 0x00000000;
        private const uint INFINITE = 0xFFFFFFFF;

        // Media Foundation GUIDs
        private static readonly Guid MF_SOURCE_READER_D3D_MANAGER = new Guid("EC822DA2-E1E9-4B29-A0D8-563C719F5269");
        private static readonly Guid MF_SOURCE_READER_DISABLE_DXVA = new Guid("AA456CFD-3943-4A1E-A77D-1838C0EA2E35");
        private static readonly Guid MF_READWRITE_ENABLE_HARDWARE_TRANSFORMS = new Guid("A634A91C-822B-41B9-A494-4DE4643612B0");
        private static readonly Guid MF_LOW_LATENCY = new Guid("9C27891A-ED7A-40E1-88E8-B22727A024EE");

        private static readonly Guid MF_MT_MAJOR_TYPE = new Guid("48EBA18E-F8C9-4687-BF11-0A74C9F96A8F");
        private static readonly Guid MF_MT_SUBTYPE = new Guid("F7E34C9A-42E8-4714-B74B-CB29D72C35E5");
        private static readonly Guid MF_MT_FRAME_SIZE = new Guid("1652C33D-D6B2-4012-B834-72030849A37D");
        private static readonly Guid MF_MT_FRAME_RATE = new Guid("C459A2E8-3D2C-4E44-B132-FEE5156C7BB0");
        private static readonly Guid MF_MT_MINIMUM_DISPLAY_APERTURE = new Guid("D7388766-18FE-48C6-A177-EE894867C8C4");
        private static readonly Guid MF_MT_GEOMETRIC_APERTURE = new Guid("66758743-7E5F-400D-980A-AA8596C85696");
        private static readonly Guid MF_MT_YUV_MATRIX = new Guid("3E23D450-2C75-4D25-A00E-B91670D12327");
        private static readonly Guid MF_MT_VIDEO_NOMINAL_RANGE = new Guid("C21B8EE5-B956-4071-8DAF-325EDF5CAB11");
        private static readonly Guid MF_PD_DURATION = new Guid("6C990D33-BB8E-477A-8598-0D5D96FCD88A");

        private static readonly Guid MFMediaType_Video = new Guid("73646976-0000-0010-8000-00AA00389B71");
        private static readonly Guid MFVideoFormat_NV12 = new Guid("3231564E-0000-0010-8000-00AA00389B71");

        // D3D11 / DXGI IIDs
        private static readonly Guid IID_IDXGIDevice = new Guid("54EC77FA-1377-44E6-8C32-88FD5F44C84C");
        private static readonly Guid IID_IDXGIAdapter = new Guid("2411E7E1-12AC-4CCF-BD14-9798E8534DC0");
        private static readonly Guid IID_IDXGIFactory2 = new Guid("50C83A1C-E072-4C48-87B0-3630FA36A6D0");
        private static readonly Guid IID_ID3D11Texture2D = new Guid("6F15AAF2-D208-4E89-9AB4-489535D34F9C");
        private static readonly Guid IID_ID3D11VideoDevice = new Guid("10EC4D5B-975A-4689-B9E4-D0AAC30FE333");
        private static readonly Guid IID_ID3D11VideoContext = new Guid("61F21C45-3C0E-4A74-9CEA-67100D9AD5E4");
        private static readonly Guid IID_IMFDXGIBuffer = new Guid("E7174CFA-1C9E-48B1-8866-626226BFC258");

        #region Native Structs & P/Invoke

        [StructLayout(LayoutKind.Sequential)]
        private struct PROPVARIANT
        {
            public ushort vt;
            public ushort wReserved1;
            public ushort wReserved2;
            public ushort wReserved3;
            public long val;
            public long extra;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct DXGI_RATIONAL
        {
            public uint Numerator;
            public uint Denominator;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct DXGI_SAMPLE_DESC
        {
            public uint Count;
            public uint Quality;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct DXGI_SWAP_CHAIN_DESC1
        {
            public uint Width;
            public uint Height;
            public uint Format;
            public int Stereo;
            public DXGI_SAMPLE_DESC SampleDesc;
            public uint BufferUsage;
            public uint BufferCount;
            public uint Scaling;
            public uint SwapEffect;
            public uint AlphaMode;
            public uint Flags;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct D3D11_TEXTURE2D_DESC
        {
            public uint Width;
            public uint Height;
            public uint MipLevels;
            public uint ArraySize;
            public uint Format;
            public DXGI_SAMPLE_DESC SampleDesc;
            public uint Usage;
            public uint BindFlags;
            public uint CPUAccessFlags;
            public uint MiscFlags;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct D3D11_MAPPED_SUBRESOURCE
        {
            public IntPtr pData;
            public uint RowPitch;
            public uint DepthPitch;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct D3D11_VIDEO_PROCESSOR_CONTENT_DESC
        {
            public uint InputFrameFormat;
            public DXGI_RATIONAL InputFrameRate;
            public uint InputWidth;
            public uint InputHeight;
            public DXGI_RATIONAL OutputFrameRate;
            public uint OutputWidth;
            public uint OutputHeight;
            public uint Usage;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC
        {
            public uint FourCC;
            public uint ViewDimension;
            public uint MipSlice;
            public uint ArraySlice;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC
        {
            public uint ViewDimension;
            public uint MipSlice;
            public uint FirstArraySlice;
            public uint ArraySize;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct D3D11_VIDEO_PROCESSOR_COLOR_SPACE
        {
            public uint Bits;

            public static D3D11_VIDEO_PROCESSOR_COLOR_SPACE Create(uint usage, uint rgbRange, uint ycbcrMatrix, uint xvYcc, uint nominalRange)
            {
                return new D3D11_VIDEO_PROCESSOR_COLOR_SPACE
                {
                    Bits = (usage & 1u)
                         | ((rgbRange & 1u) << 1)
                         | ((ycbcrMatrix & 1u) << 2)
                         | ((xvYcc & 1u) << 3)
                         | ((nominalRange & 3u) << 4)
                };
            }
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct D3D11_VIDEO_PROCESSOR_STREAM
        {
            public int Enable;
            public uint OutputIndex;
            public uint InputFrameOrField;
            public uint PastFrames;
            public uint FutureFrames;
            public IntPtr ppPastSurfaces;
            public IntPtr pInputSurface;
            public IntPtr ppFutureSurfaces;
            public IntPtr ppPastSurfacesRight;
            public IntPtr pInputSurfaceRight;
            public IntPtr ppFutureSurfacesRight;
        }

        [DllImport("mfreadwrite.dll", ExactSpelling = true)]
        private static extern int MFCreateSourceReaderFromURL(
            [MarshalAs(UnmanagedType.LPWStr)] string pwszURL,
            IMFAttributes pAttributes,
            out IntPtr ppSourceReader);

        [DllImport("mfplat.dll", ExactSpelling = true)]
        private static extern int MFCreateMediaType(out IntPtr ppMFType);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern IntPtr CreateWaitableTimerExW(
            IntPtr lpTimerAttributes,
            string lpTimerName,
            uint dwFlags,
            uint dwDesiredAccess);

        [DllImport("kernel32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool SetWaitableTimer(
            IntPtr hTimer,
            ref long pDueTime,
            int lPeriod,
            IntPtr pfnCompletionRoutine,
            IntPtr lpArgToCompletionRoutine,
            [MarshalAs(UnmanagedType.Bool)] bool fResume);

        [DllImport("kernel32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool CancelWaitableTimer(IntPtr hTimer);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern IntPtr CreateEventW(
            IntPtr lpEventAttributes,
            [MarshalAs(UnmanagedType.Bool)] bool bManualReset,
            [MarshalAs(UnmanagedType.Bool)] bool bInitialState,
            [MarshalAs(UnmanagedType.LPWStr)] string lpName);

        [DllImport("kernel32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool SetEvent(IntPtr hEvent);

        [DllImport("kernel32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool ResetEvent(IntPtr hEvent);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern uint WaitForMultipleObjects(
            uint nCount,
            [MarshalAs(UnmanagedType.LPArray)] IntPtr[] lpHandles,
            [MarshalAs(UnmanagedType.Bool)] bool bWaitAll,
            uint dwMilliseconds);

        #endregion

        #region Raw COM VTable Delegates (Exact x64 ABI, zero unused dummy slots)

        // IDXGIDevice::GetAdapter (slot 7)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int DXGIDevice_GetAdapterDelegate(IntPtr self, out IntPtr ppAdapter);

        // IDXGIObject::GetParent (slot 6)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int DXGIObject_GetParentDelegate(IntPtr self, ref Guid riid, out IntPtr ppParent);

        // IDXGIFactory2::CreateSwapChainForComposition (slot 24)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int DXGIFactory2_CreateSwapChainForCompositionDelegate(
            IntPtr self,
            IntPtr pDevice,
            ref DXGI_SWAP_CHAIN_DESC1 pDesc,
            IntPtr pRestrictToOutput,
            out IntPtr ppSwapChain);

        // IDXGISwapChain::Present (slot 8)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SwapChain_PresentDelegate(IntPtr self, uint syncInterval, uint flags);

        // IDXGISwapChain::GetBuffer (slot 9)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SwapChain_GetBufferDelegate(IntPtr self, uint buffer, ref Guid riid, out IntPtr ppSurface);

        // IDXGISwapChain::ResizeBuffers (slot 13)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SwapChain_ResizeBuffersDelegate(IntPtr self, uint bufferCount, uint width, uint height, uint newFormat, uint swapChainFlags);

        // ID3D11Device::CreateTexture2D (slot 5)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int D3D11Device_CreateTexture2DDelegate(IntPtr self, ref D3D11_TEXTURE2D_DESC pDesc, IntPtr pInitialData, out IntPtr ppTexture2D);

        // ID3D11Texture2D::GetDesc (slot 10)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void D3D11Texture2D_GetDescDelegate(IntPtr self, out D3D11_TEXTURE2D_DESC pDesc);

        // ID3D11DeviceContext::Map (slot 14) & Unmap (slot 15) & CopySubresourceRegion (slot 46) & CopyResource (slot 47) & Flush (slot 111)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int D3D11Ctx_MapDelegate(IntPtr self, IntPtr pResource, uint subresource, uint mapType, uint mapFlags, out D3D11_MAPPED_SUBRESOURCE pMappedResource);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void D3D11Ctx_UnmapDelegate(IntPtr self, IntPtr pResource, uint subresource);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void D3D11Ctx_CopySubresourceRegionDelegate(
            IntPtr self,
            IntPtr pDstResource, uint dstSubresource, uint dstX, uint dstY, uint dstZ,
            IntPtr pSrcResource, uint srcSubresource, IntPtr pSrcBox);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void D3D11Ctx_CopyResourceDelegate(IntPtr self, IntPtr pDstResource, IntPtr pSrcResource);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void D3D11Ctx_FlushDelegate(IntPtr self);

        // ID3D11VideoDevice slots: CreateVideoProcessor(4), CreateVideoProcessorInputView(8), CreateVideoProcessorOutputView(9), CreateVideoProcessorEnumerator(10)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int VideoDevice_CreateVideoProcessorDelegate(IntPtr self, IntPtr pEnum, uint rateConversionIndex, out IntPtr ppVideoProcessor);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int VideoDevice_CreateVideoProcessorInputViewDelegate(IntPtr self, IntPtr pResource, IntPtr pEnum, ref D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC pDesc, out IntPtr ppVPIView);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int VideoDevice_CreateVideoProcessorOutputViewDelegate(IntPtr self, IntPtr pResource, IntPtr pEnum, ref D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC pDesc, out IntPtr ppVPOView);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int VideoDevice_CreateVideoProcessorEnumeratorDelegate(IntPtr self, ref D3D11_VIDEO_PROCESSOR_CONTENT_DESC pDesc, out IntPtr ppEnum);

        // ID3D11VideoContext slots:
        // VideoProcessorSetOutputTargetRect(13), VideoProcessorSetOutputColorSpace(15),
        // VideoProcessorSetStreamColorSpace(28), VideoProcessorSetStreamSourceRect(30),
        // VideoProcessorSetStreamDestRect(31), VideoProcessorSetStreamAutoProcessingMode(37), VideoProcessorBlt(53)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void VideoCtx_SetOutputTargetRectDelegate(IntPtr self, IntPtr pVideoProcessor, int enable, ref Native.RECT pRect);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void VideoCtx_SetOutputColorSpaceDelegate(IntPtr self, IntPtr pVideoProcessor, ref D3D11_VIDEO_PROCESSOR_COLOR_SPACE pColorSpace);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void VideoCtx_SetOutputAlphaFillModeDelegate(IntPtr self, IntPtr pVideoProcessor, uint alphaFillMode, uint streamIndex);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void VideoCtx_SetStreamColorSpaceDelegate(IntPtr self, IntPtr pVideoProcessor, uint streamIndex, ref D3D11_VIDEO_PROCESSOR_COLOR_SPACE pColorSpace);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void VideoCtx_SetStreamSourceRectDelegate(IntPtr self, IntPtr pVideoProcessor, uint streamIndex, int enable, ref Native.RECT pRect);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void VideoCtx_SetStreamDestRectDelegate(IntPtr self, IntPtr pVideoProcessor, uint streamIndex, int enable, ref Native.RECT pRect);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate void VideoCtx_SetStreamAutoProcessingModeDelegate(IntPtr self, IntPtr pVideoProcessor, uint streamIndex, int enable);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int VideoCtx_VideoProcessorBltDelegate(
            IntPtr self,
            IntPtr pVideoProcessor,
            IntPtr pView,
            uint outputFrame,
            uint streamCount,
            ref D3D11_VIDEO_PROCESSOR_STREAM pStreams);

        // IMFSourceReader slots: SetStreamSelection(4), GetNativeMediaType(5), GetCurrentMediaType(6), SetCurrentMediaType(7), SetCurrentPosition(8), ReadSample(9), Flush(10), GetPresentationAttribute(12)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SourceReader_SetStreamSelectionDelegate(IntPtr self, uint dwStreamIndex, int fSelected);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SourceReader_GetNativeMediaTypeDelegate(IntPtr self, uint dwStreamIndex, uint dwMediaTypeIndex, out IntPtr ppMediaType);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SourceReader_GetCurrentMediaTypeDelegate(IntPtr self, uint dwStreamIndex, out IntPtr ppMediaType);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SourceReader_SetCurrentMediaTypeDelegate(IntPtr self, uint dwStreamIndex, IntPtr pdwReserved, IntPtr pMediaType);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SourceReader_SetCurrentPositionDelegate(IntPtr self, ref Guid guidTimeFormat, ref PROPVARIANT varPosition);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SourceReader_ReadSampleDelegate(
            IntPtr self,
            uint dwStreamIndex,
            uint dwControlFlags,
            out uint pdwActualStreamIndex,
            out uint pdwStreamFlags,
            out long pllTimestamp,
            out IntPtr ppSample);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SourceReader_FlushDelegate(IntPtr self, uint dwStreamIndex);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int SourceReader_GetPresentationAttributeDelegate(IntPtr self, uint dwStreamIndex, ref Guid guidAttribute, IntPtr pvarAttribute);

        // IMFSample slots (inherits IMFAttributes: 3..32): GetBufferByIndex(40), ConvertToContiguousBuffer(41)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int Sample_GetBufferByIndexDelegate(IntPtr self, uint dwIndex, out IntPtr ppBuffer);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int Sample_ConvertToContiguousBufferDelegate(IntPtr self, out IntPtr ppBuffer);

        // IMFDXGIBuffer slots: GetResource(3), GetSubresourceIndex(4)
        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int DXGIBuffer_GetResourceDelegate(IntPtr self, ref Guid riid, out IntPtr ppvObject);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int DXGIBuffer_GetSubresourceIndexDelegate(IntPtr self, out uint puSubresource);

        private static T GetVtbl<T>(IntPtr comPtr, int slotIndex) where T : class
        {
            IntPtr vtbl = Marshal.ReadIntPtr(comPtr);
            IntPtr fnPtr = Marshal.ReadIntPtr(vtbl, slotIndex * IntPtr.Size);
            return (T)(object)Marshal.GetDelegateForFunctionPointer(fnPtr, typeof(T));
        }

        private static void SafeRelease(ref IntPtr ptr)
        {
            if (ptr != IntPtr.Zero)
            {
                try { Marshal.Release(ptr); } catch { }
                ptr = IntPtr.Zero;
            }
        }

        #endregion

        // Borrowed (AddRef'd) D3D11 / DXGI / DComp handles from WallpaperPlayerForm
        private IntPtr _d3dDevicePtr;
        private IntPtr _d3dCtxPtr;
        private IMFDXGIDeviceManager _dxgiMgr;
        private IDCompositionDevice _dcompDevice;
        private IDCompositionVisual _rootVisual;

        // Owned DirectComposition & SwapChain objects
        private IDCompositionVisual _videoVisual;
        private IntPtr _swapChainPtr;
        private object _swapChainComObj;

        // Owned D3D11 Video Processor objects
        private IntPtr _videoDevicePtr;
        private IntPtr _videoCtxPtr;
        private IntPtr _vpEnumPtr;
        private IntPtr _vpPtr;
        private IntPtr _vpOutputViewPtr;

        // Owned IMFSourceReader
        private IntPtr _sourceReaderPtr;

        // Cached vtable delegates for hot paths (zero allocations per frame)
        private D3D11Ctx_CopySubresourceRegionDelegate _fnCopySubresourceRegion;
        private D3D11Ctx_FlushDelegate _fnFlushCtx;
        private VideoCtx_SetOutputTargetRectDelegate _fnSetOutputTargetRect;
        private VideoCtx_SetOutputColorSpaceDelegate _fnSetOutputColorSpace;
        private VideoCtx_SetOutputAlphaFillModeDelegate _fnSetOutputAlphaFillMode;
        private VideoCtx_SetStreamColorSpaceDelegate _fnSetStreamColorSpace;
        private VideoCtx_SetStreamSourceRectDelegate _fnSetStreamSourceRect;
        private VideoCtx_SetStreamDestRectDelegate _fnSetStreamDestRect;
        private VideoCtx_SetStreamAutoProcessingModeDelegate _fnSetStreamAutoProcessingMode;
        private VideoCtx_VideoProcessorBltDelegate _fnVideoProcessorBlt;
        private SwapChain_PresentDelegate _fnSwapChainPresent;
        private SwapChain_GetBufferDelegate _fnSwapChainGetBuffer;
        private SourceReader_ReadSampleDelegate _fnReadSample;
        private SourceReader_SetCurrentPositionDelegate _fnSetCurrentPosition;
        private SourceReader_FlushDelegate _fnFlush;

        // 5-Slot NV12 GPU Ring Buffer
        private readonly IntPtr[] _ringTex = new IntPtr[RingCapacity];
        private readonly IntPtr[] _ringInView = new IntPtr[RingCapacity];
        private readonly double[] _ringPtsSec = new double[RingCapacity];
        private int _ringHead;
        private int _ringTail;
        private int _ringCount;
        private int _ringEpoch;
        private readonly object _ringLock = new object();
        private readonly object _d3dCtxLock = new object();
        private readonly object _readerLock = new object();

        // Video geometry & color metadata
        private uint _texWidth;
        private uint _texHeight;
        private uint _videoWidth;
        private uint _videoHeight;
        private Native.RECT _displayAperture;
        private uint _fpsNum = 30;
        private uint _fpsDen = 1;
        private double _frameDurationSec = 1.0 / 30.0;
        private long _frameDurationHns = 333333;
        private long _frameDurationQpcTicks;
        private double _durationSec;
        private double _bakedOverlapSec;
        private long _loopEndHns;
        private bool _isBt709 = true;
        private bool _isFullRange = false;

        // Target swapchain dimensions
        private int _targetW;
        private int _targetH;
        private bool _vpConfigDirty = true;
        private uint _vpOutputFrameIndex;
        private int _lastPresentedSlot = -1;

        // Threading & synchronization
        private Thread _decoderThread;
        private Thread _presenterThread;
        private volatile bool _stopRequested;
        private volatile bool _paused;
        private volatile bool _disposed;
        private readonly ManualResetEventSlim _playEvent = new ManualResetEventSlim(true);
        private IntPtr _hTimer = IntPtr.Zero;
        private IntPtr _hPresenterWakeEvent = IntPtr.Zero;

        // Pending seek state (handled cleanly on decoder thread)
        private volatile bool _seekRequested;
        private double _seekTargetSec;

        // Diagnostics & state
        private double _currentTimeSec;
        private long _presentedFrameCount;
        private int _loopWrapCount;
        private double _lastSeekMs;
        private double _maxSeekMs;
        private int _ringUnderrunCount;

        public bool IsHardwareDxvaActive { get; private set; }
        public long PresentedFrameCount { get { return Interlocked.Read(ref _presentedFrameCount); } }
        public int LoopWrapCount { get { return Volatile.Read(ref _loopWrapCount); } }
        public double LastSeekMs { get { return Volatile.Read(ref _lastSeekMs); } }
        public double MaxSeekMs { get { return Volatile.Read(ref _maxSeekMs); } }
        public int RingUnderrunCount { get { return Volatile.Read(ref _ringUnderrunCount); } }
        public double CurrentTime { get { return Volatile.Read(ref _currentTimeSec); } }
        public double Duration { get { return _durationSec; } }
        public uint VideoWidth { get { return _videoWidth; } }
        public uint VideoHeight { get { return _videoHeight; } }
        public bool IsPaused { get { return _paused; } }
        public string LastError { get; private set; }

        public bool Initialize(
            string videoPath,
            double bakedOverlapSec,
            int targetWidth,
            int targetHeight,
            bool startPaused,
            IntPtr d3dDevicePtr,
            IntPtr d3dCtxPtr,
            IMFDXGIDeviceManager dxgiMgr,
            IDCompositionDevice dcompDevice,
            IDCompositionVisual rootVisual)
        {
            if (string.IsNullOrEmpty(videoPath) || !File.Exists(videoPath))
            {
                LastError = "Video file not found";
                return false;
            }
            if (d3dDevicePtr == IntPtr.Zero || d3dCtxPtr == IntPtr.Zero || dxgiMgr == null || dcompDevice == null || rootVisual == null)
            {
                LastError = "Missing D3D11/DXGI/DComp handles";
                return false;
            }

            _bakedOverlapSec = bakedOverlapSec;
            _targetW = Math.Max(1, targetWidth);
            _targetH = Math.Max(1, targetHeight);
            _paused = startPaused;
            if (startPaused) _playEvent.Reset(); else _playEvent.Set();

            // Borrow & AddRef D3D11 device + context so lifetime is deterministic
            Marshal.AddRef(d3dDevicePtr);
            _d3dDevicePtr = d3dDevicePtr;
            Marshal.AddRef(d3dCtxPtr);
            _d3dCtxPtr = d3dCtxPtr;
            _dxgiMgr = dxgiMgr;
            _dcompDevice = dcompDevice;
            _rootVisual = rootVisual;

            try
            {
                // 1. Query ID3D11VideoDevice & ID3D11VideoContext
                Guid iidVd = IID_ID3D11VideoDevice;
                int hr = Marshal.QueryInterface(_d3dDevicePtr, ref iidVd, out _videoDevicePtr);
                if (hr < 0 || _videoDevicePtr == IntPtr.Zero)
                {
                    LastError = "QI ID3D11VideoDevice failed: 0x" + hr.ToString("X8");
                    return false;
                }

                Guid iidVc = IID_ID3D11VideoContext;
                hr = Marshal.QueryInterface(_d3dCtxPtr, ref iidVc, out _videoCtxPtr);
                if (hr < 0 || _videoCtxPtr == IntPtr.Zero)
                {
                    LastError = "QI ID3D11VideoContext failed: 0x" + hr.ToString("X8");
                    return false;
                }

                // Cache hot-path D3D11/VideoContext delegates
                _fnCopySubresourceRegion = GetVtbl<D3D11Ctx_CopySubresourceRegionDelegate>(_d3dCtxPtr, 46);
                _fnFlushCtx = GetVtbl<D3D11Ctx_FlushDelegate>(_d3dCtxPtr, 111);
                _fnSetOutputTargetRect = GetVtbl<VideoCtx_SetOutputTargetRectDelegate>(_videoCtxPtr, 13);
                _fnSetOutputColorSpace = GetVtbl<VideoCtx_SetOutputColorSpaceDelegate>(_videoCtxPtr, 15);
                _fnSetOutputAlphaFillMode = GetVtbl<VideoCtx_SetOutputAlphaFillModeDelegate>(_videoCtxPtr, 16);
                _fnSetStreamColorSpace = GetVtbl<VideoCtx_SetStreamColorSpaceDelegate>(_videoCtxPtr, 28);
                _fnSetStreamSourceRect = GetVtbl<VideoCtx_SetStreamSourceRectDelegate>(_videoCtxPtr, 30);
                _fnSetStreamDestRect = GetVtbl<VideoCtx_SetStreamDestRectDelegate>(_videoCtxPtr, 31);
                _fnSetStreamAutoProcessingMode = GetVtbl<VideoCtx_SetStreamAutoProcessingModeDelegate>(_videoCtxPtr, 37);
                _fnVideoProcessorBlt = GetVtbl<VideoCtx_VideoProcessorBltDelegate>(_videoCtxPtr, 53);

                // 2. Create Hardware DXVA IMFSourceReader
                if (!InitSourceReader(videoPath))
                    return false;

                // 3. Create single IDXGISwapChain1 via CreateSwapChainForComposition
                if (!InitSwapChainAndVisual())
                    return false;

                // 4. Synchronously decode Frame 0 to verify true Hardware DXVA (IMFDXGIBuffer),
                //    inspect exact NV12 surface dimensions (e.g. 2880x1808 padded), allocate 5-slot
                //    GPU ring buffer + ID3D11VideoProcessor, and present Frame 0 immediately!
                if (!DecodeAndPrimeFirstFrame())
                    return false;

                // 5. Create High-Resolution Waitable Timer & wake event (ZERO timeBeginPeriod!)
                _hTimer = CreateWaitableTimerExW(IntPtr.Zero, null, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
                if (_hTimer == IntPtr.Zero)
                {
                    _hTimer = CreateWaitableTimerExW(IntPtr.Zero, null, 0, TIMER_ALL_ACCESS);
                }
                if (_hTimer == IntPtr.Zero)
                {
                    LastError = "CreateWaitableTimerExW failed";
                    return false;
                }
                _hPresenterWakeEvent = CreateEventW(IntPtr.Zero, false, false, null);
                if (_hPresenterWakeEvent == IntPtr.Zero)
                {
                    LastError = "CreateEventW failed";
                    return false;
                }

                IsHardwareDxvaActive = true;

                // 6. Launch Producer (Decoder) & Consumer (Presenter) threads
                _decoderThread = new Thread(DecoderLoop)
                {
                    IsBackground = true,
                    Name = "DirectDxvaDecoder",
                    Priority = ThreadPriority.Normal
                };
                _presenterThread = new Thread(PresenterLoop)
                {
                    IsBackground = true,
                    Name = "DirectDxvaPresenter",
                    Priority = ThreadPriority.AboveNormal
                };

                _decoderThread.Start();
                _presenterThread.Start();
                return true;
            }
            catch (Exception ex)
            {
                LastError = "DirectDxvaPlayer.Initialize exception: " + ex.Message;
                return false;
            }
        }

        private bool InitSourceReader(string videoPath)
        {
            IMFAttributes attrs = null;
            IntPtr desiredTypePtr = IntPtr.Zero;
            try
            {
                int hr = Native.MFCreateAttributes(out attrs, 4);
                if (hr < 0 || attrs == null)
                {
                    LastError = "MFCreateAttributes failed: 0x" + hr.ToString("X8");
                    return false;
                }

                Guid kD3d = MF_SOURCE_READER_D3D_MANAGER;
                Guid kHw = MF_READWRITE_ENABLE_HARDWARE_TRANSFORMS;
                Guid kDisableDxva = MF_SOURCE_READER_DISABLE_DXVA;
                Guid kLowLat = MF_LOW_LATENCY;

                attrs.SetUnknown(ref kD3d, _dxgiMgr);
                attrs.SetUINT32(ref kHw, 1);
                attrs.SetUINT32(ref kDisableDxva, 0);
                attrs.SetUINT32(ref kLowLat, 0);

                hr = MFCreateSourceReaderFromURL(videoPath, attrs, out _sourceReaderPtr);
                if (hr < 0 || _sourceReaderPtr == IntPtr.Zero)
                {
                    LastError = "MFCreateSourceReaderFromURL failed: 0x" + hr.ToString("X8");
                    return false;
                }

                // Cache source reader vtable delegates
                var fnSetStreamSel = GetVtbl<SourceReader_SetStreamSelectionDelegate>(_sourceReaderPtr, 4);
                var fnSetCurType = GetVtbl<SourceReader_SetCurrentMediaTypeDelegate>(_sourceReaderPtr, 7);
                _fnSetCurrentPosition = GetVtbl<SourceReader_SetCurrentPositionDelegate>(_sourceReaderPtr, 8);
                _fnReadSample = GetVtbl<SourceReader_ReadSampleDelegate>(_sourceReaderPtr, 9);
                _fnFlush = GetVtbl<SourceReader_FlushDelegate>(_sourceReaderPtr, 10);

                // Deselect all streams, then select ONLY first video stream (zero audio decode overhead)
                fnSetStreamSel(_sourceReaderPtr, MF_SOURCE_READER_ALL_STREAMS, 0);
                hr = fnSetStreamSel(_sourceReaderPtr, MF_SOURCE_READER_FIRST_VIDEO_STREAM, 1);
                if (hr < 0)
                {
                    LastError = "SetStreamSelection(FIRST_VIDEO_STREAM) failed: 0x" + hr.ToString("X8");
                    return false;
                }

                // Request NV12 hardware output
                hr = MFCreateMediaType(out desiredTypePtr);
                if (hr < 0 || desiredTypePtr == IntPtr.Zero)
                {
                    LastError = "MFCreateMediaType failed: 0x" + hr.ToString("X8");
                    return false;
                }

                var mtAttrs = (IMFAttributes)Marshal.GetObjectForIUnknown(desiredTypePtr);
                try
                {
                    Guid kMajor = MF_MT_MAJOR_TYPE;
                    Guid kSub = MF_MT_SUBTYPE;
                    Guid vVideo = MFMediaType_Video;
                    Guid vNv12 = MFVideoFormat_NV12;
                    mtAttrs.SetGUID(ref kMajor, ref vVideo);
                    mtAttrs.SetGUID(ref kSub, ref vNv12);
                }
                finally
                {
                    Marshal.ReleaseComObject(mtAttrs);
                }

                hr = fnSetCurType(_sourceReaderPtr, MF_SOURCE_READER_FIRST_VIDEO_STREAM, IntPtr.Zero, desiredTypePtr);
                if (hr < 0)
                {
                    LastError = "SetCurrentMediaType(NV12) failed: 0x" + hr.ToString("X8");
                    return false;
                }

                // Read negotiated output media type & duration
                if (!ReadNegotiatedMediaType())
                    return false;

                ReadDurationAndLoopBounds();
                return true;
            }
            finally
            {
                SafeRelease(ref desiredTypePtr);
                if (attrs != null)
                {
                    try { Marshal.ReleaseComObject(attrs); } catch { }
                }
            }
        }

        private bool ReadNegotiatedMediaType()
        {
            IntPtr curTypePtr = IntPtr.Zero;
            try
            {
                var fnGetCurType = GetVtbl<SourceReader_GetCurrentMediaTypeDelegate>(_sourceReaderPtr, 6);
                int hr = fnGetCurType(_sourceReaderPtr, MF_SOURCE_READER_FIRST_VIDEO_STREAM, out curTypePtr);
                if (hr < 0 || curTypePtr == IntPtr.Zero)
                {
                    LastError = "GetCurrentMediaType failed: 0x" + hr.ToString("X8");
                    return false;
                }

                var mt = (IMFAttributes)Marshal.GetObjectForIUnknown(curTypePtr);
                try
                {
                    Guid kSize = MF_MT_FRAME_SIZE;
                    ulong packedSize;
                    if (mt.GetUINT64(ref kSize, out packedSize) < 0)
                    {
                        LastError = "MF_MT_FRAME_SIZE missing";
                        return false;
                    }
                    uint fw = (uint)(packedSize >> 32);
                    uint fh = (uint)(packedSize & 0xFFFFFFFFUL);
                    if (fw == 0 || fh == 0)
                    {
                        LastError = "Invalid video frame size";
                        return false;
                    }

                    uint vidW = fw;
                    uint vidH = fh;
                    Native.RECT aperture = new Native.RECT { Left = 0, Top = 0, Right = (int)fw, Bottom = (int)fh };

                    // Read MF_MT_MINIMUM_DISPLAY_APERTURE or MF_MT_GEOMETRIC_APERTURE (handles 1808->1800 H.264 padding)
                    bool hasAperture = TryReadAperture(mt, MF_MT_MINIMUM_DISPLAY_APERTURE, out aperture);
                    if (!hasAperture)
                    {
                        Native.RECT geom;
                        if (TryReadAperture(mt, MF_MT_GEOMETRIC_APERTURE, out geom))
                        {
                            aperture = geom;
                            hasAperture = true;
                        }
                    }
                    if (!hasAperture)
                    {
                        // Fallback to native container dimensions (MP4 box width/height, e.g. 2880x1800 vs 2880x1808 padded)
                        IntPtr nativeTypePtr = IntPtr.Zero;
                        try
                        {
                            var fnGetNative = GetVtbl<SourceReader_GetNativeMediaTypeDelegate>(_sourceReaderPtr, 5);
                            if (fnGetNative(_sourceReaderPtr, MF_SOURCE_READER_FIRST_VIDEO_STREAM, 0, out nativeTypePtr) >= 0 && nativeTypePtr != IntPtr.Zero)
                            {
                                var nmt = (IMFAttributes)Marshal.GetObjectForIUnknown(nativeTypePtr);
                                try
                                {
                                    ulong nPacked;
                                    Guid kNSize = MF_MT_FRAME_SIZE;
                                    if (nmt.GetUINT64(ref kNSize, out nPacked) >= 0)
                                    {
                                        uint nw = (uint)(nPacked >> 32);
                                        uint nh = (uint)(nPacked & 0xFFFFFFFFUL);
                                        if (nw > 0 && nh > 0 && nw <= fw && nh <= fh)
                                        {
                                            aperture = new Native.RECT { Left = 0, Top = 0, Right = (int)nw, Bottom = (int)nh };
                                        }
                                    }
                                }
                                finally { Marshal.ReleaseComObject(nmt); }
                            }
                        }
                        finally { SafeRelease(ref nativeTypePtr); }
                    }
                    if (aperture.Width > 0 && aperture.Height > 0)
                    {
                        vidW = (uint)aperture.Width;
                        vidH = (uint)aperture.Height;
                    }

                    // Frame rate
                    Guid kFps = MF_MT_FRAME_RATE;
                    ulong packedFps;
                    if (mt.GetUINT64(ref kFps, out packedFps) >= 0)
                    {
                        uint num = (uint)(packedFps >> 32);
                        uint den = (uint)(packedFps & 0xFFFFFFFFUL);
                        if (num > 0 && den > 0)
                        {
                            double fps = (double)num / den;
                            if (fps >= 5.0 && fps <= 240.0)
                            {
                                _fpsNum = num;
                                _fpsDen = den;
                            }
                        }
                    }
                    _frameDurationSec = (double)_fpsDen / _fpsNum;
                    _frameDurationHns = Math.Max(10000L, (long)Math.Round(_frameDurationSec * 10000000.0));
                    _frameDurationQpcTicks = Math.Max(1L, (long)Math.Round(_frameDurationSec * Stopwatch.Frequency));

                    // YUV Matrix (default BT.709 for height >= 720, else BT.601)
                    bool bt709 = (vidH >= 720);
                    Guid kYuv = MF_MT_YUV_MATRIX;
                    uint yuvMatrix;
                    if (mt.GetUINT32(ref kYuv, out yuvMatrix) >= 0)
                    {
                        if (yuvMatrix == MFVideoTransferMatrix_BT601) bt709 = false;
                        else if (yuvMatrix == MFVideoTransferMatrix_BT709) bt709 = true;
                    }

                    // Nominal Range (default studio 16-235)
                    bool fullRange = false;
                    Guid kRange = MF_MT_VIDEO_NOMINAL_RANGE;
                    uint nomRange;
                    if (mt.GetUINT32(ref kRange, out nomRange) >= 0)
                    {
                        if (nomRange == MFNominalRange_0_255) fullRange = true;
                        else if (nomRange == MFNominalRange_16_235) fullRange = false;
                    }

                    lock (_d3dCtxLock)
                    {
                        _videoWidth = vidW;
                        _videoHeight = vidH;
                        _displayAperture = aperture;
                        _isBt709 = bt709;
                        _isFullRange = fullRange;
                        _vpConfigDirty = true;
                    }
                    return true;
                }
                finally
                {
                    Marshal.ReleaseComObject(mt);
                }
            }
            finally
            {
                SafeRelease(ref curTypePtr);
            }
        }

        private static bool TryReadAperture(IMFAttributes mt, Guid key, out Native.RECT rect)
        {
            rect = new Native.RECT();
            byte[] buf = new byte[16];
            uint cbRead;
            if (mt.GetBlob(ref key, buf, 16, out cbRead) >= 0 && cbRead >= 16)
            {
                // MFVideoArea: { MFOffset OffsetX (WORD fract, short value); MFOffset OffsetY (WORD fract, short value); SIZE Area (int cx, int cy); }
                short ox = BitConverter.ToInt16(buf, 2);
                short oy = BitConverter.ToInt16(buf, 6);
                int w = BitConverter.ToInt32(buf, 8);
                int h = BitConverter.ToInt32(buf, 12);
                if (w > 0 && h > 0 && ox >= 0 && oy >= 0)
                {
                    rect = new Native.RECT { Left = ox, Top = oy, Right = ox + w, Bottom = oy + h };
                    return true;
                }
            }
            return false;
        }

        private void ReadDurationAndLoopBounds()
        {
            var fnGetPresAttr = GetVtbl<SourceReader_GetPresentationAttributeDelegate>(_sourceReaderPtr, 12);
            Guid kDur = MF_PD_DURATION;
            IntPtr pVar = Marshal.AllocCoTaskMem(24);
            try
            {
                for (int i = 0; i < 24; i++) Marshal.WriteByte(pVar, i, 0);
                int hr = fnGetPresAttr(_sourceReaderPtr, MF_SOURCE_READER_MEDIASOURCE, ref kDur, pVar);
                if (hr >= 0)
                {
                    ushort vt = (ushort)Marshal.ReadInt16(pVar, 0);
                    if (vt == 20 /* VT_I8 */ || vt == 21 /* VT_UI8 */)
                    {
                        long durHns = Marshal.ReadInt64(pVar, 8);
                        if (durHns > 0)
                        {
                            _durationSec = durHns / 10000000.0;
                        }
                    }
                }
            }
            finally
            {
                try { Native.PropVariantClear(pVar); } catch { }
                Marshal.FreeCoTaskMem(pVar);
            }

            if (_bakedOverlapSec > 0.05 && _durationSec > _bakedOverlapSec + 0.5)
            {
                long activeEndHns = (long)Math.Round((_durationSec - _bakedOverlapSec) * 10000000.0);
                _loopEndHns = Math.Max(_frameDurationHns, activeEndHns - (_frameDurationHns / 2));
            }
            else
            {
                _loopEndHns = 0;
            }
        }

        private bool InitSwapChainAndVisual()
        {
            IntPtr dxgiDevPtr = IntPtr.Zero;
            IntPtr adapterPtr = IntPtr.Zero;
            IntPtr factory2Ptr = IntPtr.Zero;
            try
            {
                Guid iidDxgiDev = IID_IDXGIDevice;
                int hr = Marshal.QueryInterface(_d3dDevicePtr, ref iidDxgiDev, out dxgiDevPtr);
                if (hr < 0 || dxgiDevPtr == IntPtr.Zero)
                {
                    LastError = "QI IDXGIDevice failed: 0x" + hr.ToString("X8");
                    return false;
                }

                var fnGetAdapter = GetVtbl<DXGIDevice_GetAdapterDelegate>(dxgiDevPtr, 7);
                hr = fnGetAdapter(dxgiDevPtr, out adapterPtr);
                if (hr < 0 || adapterPtr == IntPtr.Zero)
                {
                    LastError = "IDXGIDevice::GetAdapter failed: 0x" + hr.ToString("X8");
                    return false;
                }

                var fnGetParent = GetVtbl<DXGIObject_GetParentDelegate>(adapterPtr, 6);
                Guid iidFactory2 = IID_IDXGIFactory2;
                hr = fnGetParent(adapterPtr, ref iidFactory2, out factory2Ptr);
                if (hr < 0 || factory2Ptr == IntPtr.Zero)
                {
                    LastError = "IDXGIAdapter::GetParent(IDXGIFactory2) failed: 0x" + hr.ToString("X8");
                    return false;
                }

                var desc = new DXGI_SWAP_CHAIN_DESC1
                {
                    Width = (uint)_targetW,
                    Height = (uint)_targetH,
                    Format = DXGI_FORMAT_B8G8R8A8_UNORM,
                    Stereo = 0,
                    SampleDesc = new DXGI_SAMPLE_DESC { Count = 1, Quality = 0 },
                    BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT,
                    BufferCount = 2,
                    Scaling = DXGI_SCALING_STRETCH,
                    SwapEffect = DXGI_SWAP_EFFECT_FLIP_DISCARD,
                    AlphaMode = DXGI_ALPHA_MODE_IGNORE,
                    Flags = 0
                };

                var fnCreateSwapChain = GetVtbl<DXGIFactory2_CreateSwapChainForCompositionDelegate>(factory2Ptr, 24);
                hr = fnCreateSwapChain(factory2Ptr, _d3dDevicePtr, ref desc, IntPtr.Zero, out _swapChainPtr);
                if (hr < 0 || _swapChainPtr == IntPtr.Zero)
                {
                    // Fallback to PREMULTIPLIED if driver rejects IGNORE
                    desc.AlphaMode = DXGI_ALPHA_MODE_PREMULTIPLIED;
                    hr = fnCreateSwapChain(factory2Ptr, _d3dDevicePtr, ref desc, IntPtr.Zero, out _swapChainPtr);
                }
                if (hr < 0 || _swapChainPtr == IntPtr.Zero)
                {
                    LastError = "CreateSwapChainForComposition failed: 0x" + hr.ToString("X8");
                    return false;
                }

                _fnSwapChainPresent = GetVtbl<SwapChain_PresentDelegate>(_swapChainPtr, 8);
                _fnSwapChainGetBuffer = GetVtbl<SwapChain_GetBufferDelegate>(_swapChainPtr, 9);

                // Create ONE visual child on _rootVisual and bind the SwapChain ONCE (NEVER swap visuals!)
                hr = _dcompDevice.CreateVisual(out _videoVisual);
                if (hr < 0 || _videoVisual == null)
                {
                    LastError = "DComp CreateVisual failed: 0x" + hr.ToString("X8");
                    return false;
                }

                _swapChainComObj = Marshal.GetObjectForIUnknown(_swapChainPtr);
                hr = _videoVisual.SetContent(_swapChainComObj);
                if (hr < 0)
                {
                    LastError = "DComp Visual.SetContent(SwapChain) failed: 0x" + hr.ToString("X8");
                    return false;
                }

                hr = _rootVisual.AddVisual(_videoVisual, true, null);
                if (hr < 0)
                {
                    LastError = "DComp RootVisual.AddVisual failed: 0x" + hr.ToString("X8");
                    return false;
                }

                hr = _dcompDevice.Commit();
                if (hr < 0)
                {
                    LastError = "DComp Commit failed: 0x" + hr.ToString("X8");
                    return false;
                }

                return true;
            }
            finally
            {
                SafeRelease(ref factory2Ptr);
                SafeRelease(ref adapterPtr);
                SafeRelease(ref dxgiDevPtr);
            }
        }

        private bool DecodeAndPrimeFirstFrame()
        {
            // Read up to 4 samples in case first returns CURRENTMEDIATYPECHANGED or empty
            for (int attempt = 0; attempt < 4; attempt++)
            {
                uint actualIdx, flags;
                long tsHns;
                IntPtr samplePtr = IntPtr.Zero;
                int hr = _fnReadSample(_sourceReaderPtr, MF_SOURCE_READER_FIRST_VIDEO_STREAM, 0, out actualIdx, out flags, out tsHns, out samplePtr);
                if (hr < 0 || (flags & MF_SOURCE_READERF_ERROR) != 0)
                {
                    SafeRelease(ref samplePtr);
                    LastError = "Initial ReadSample failed: 0x" + hr.ToString("X8");
                    return false;
                }

                if ((flags & MF_SOURCE_READERF_CURRENTMEDIATYPECHANGED) != 0)
                {
                    ReadNegotiatedMediaType();
                }

                if (samplePtr == IntPtr.Zero)
                {
                    if ((flags & MF_SOURCE_READERF_ENDOFSTREAM) != 0)
                    {
                        LastError = "Initial ReadSample hit EOF immediately";
                        return false;
                    }
                    continue;
                }

                try
                {
                    IntPtr srcTexPtr;
                    uint subIdx;
                    if (!ExtractDxgiTexture(samplePtr, out srcTexPtr, out subIdx))
                    {
                        LastError = "Hardware DXVA IMFDXGIBuffer unavailable (falling back to IMFMediaEngine)";
                        return false;
                    }

                    try
                    {
                        // Inspect actual decoded NV12 texture dimensions (handles H.264 16px macroblock padding)
                        var fnGetDesc = GetVtbl<D3D11Texture2D_GetDescDelegate>(srcTexPtr, 10);
                        D3D11_TEXTURE2D_DESC srcDesc;
                        fnGetDesc(srcTexPtr, out srcDesc);
                        _texWidth = srcDesc.Width;
                        _texHeight = srcDesc.Height;

                        // Allocate 5-slot NV12 GPU Ring Buffer + ID3D11VideoProcessor
                        if (!InitVideoProcessorAndRing(srcDesc.Format))
                            return false;

                        // Copy Frame 0 into ring slot 0 and present immediately so startup has zero black flash
                        lock (_d3dCtxLock)
                        {
                            _fnCopySubresourceRegion(_d3dCtxPtr, _ringTex[0], 0, 0, 0, 0, srcTexPtr, subIdx, IntPtr.Zero);
                            PresentSlotLocked(0);
                        }

                        _currentTimeSec = Math.Max(0.0, tsHns / 10000000.0);
                        Interlocked.Increment(ref _presentedFrameCount);
                        return true;
                    }
                    finally
                    {
                        SafeRelease(ref srcTexPtr);
                    }
                }
                finally
                {
                    SafeRelease(ref samplePtr);
                }
            }

            LastError = "Failed to decode initial video frame";
            return false;
        }

        private bool InitVideoProcessorAndRing(uint nv12Format)
        {
            if (nv12Format == 0) nv12Format = DXGI_FORMAT_NV12;

            var contentDesc = new D3D11_VIDEO_PROCESSOR_CONTENT_DESC
            {
                InputFrameFormat = 0, // PROGRESSIVE
                InputFrameRate = new DXGI_RATIONAL { Numerator = _fpsNum, Denominator = _fpsDen },
                InputWidth = _texWidth,
                InputHeight = _texHeight,
                OutputFrameRate = new DXGI_RATIONAL { Numerator = _fpsNum, Denominator = _fpsDen },
                OutputWidth = (uint)_targetW,
                OutputHeight = (uint)_targetH,
                Usage = 0 // PLAYBACK_NORMAL
            };

            var fnCreateEnum = GetVtbl<VideoDevice_CreateVideoProcessorEnumeratorDelegate>(_videoDevicePtr, 10);
            int hr = fnCreateEnum(_videoDevicePtr, ref contentDesc, out _vpEnumPtr);
            if (hr < 0 || _vpEnumPtr == IntPtr.Zero)
            {
                LastError = "CreateVideoProcessorEnumerator failed: 0x" + hr.ToString("X8");
                return false;
            }

            var fnCreateVp = GetVtbl<VideoDevice_CreateVideoProcessorDelegate>(_videoDevicePtr, 4);
            hr = fnCreateVp(_videoDevicePtr, _vpEnumPtr, 0, out _vpPtr);
            if (hr < 0 || _vpPtr == IntPtr.Zero)
            {
                LastError = "CreateVideoProcessor failed: 0x" + hr.ToString("X8");
                return false;
            }

            var fnCreateTex = GetVtbl<D3D11Device_CreateTexture2DDelegate>(_d3dDevicePtr, 5);
            var fnCreateInView = GetVtbl<VideoDevice_CreateVideoProcessorInputViewDelegate>(_videoDevicePtr, 8);

            // Try BindFlags = 0 first (purest GPU NV12 surface), then D3D11_BIND_SHADER_RESOURCE, then D3D11_BIND_DECODER
            uint[] bindCandidates = { 0u, D3D11_BIND_SHADER_RESOURCE, D3D11_BIND_DECODER };
            uint chosenBind = 0u;
            bool probeOk = false;

            for (int b = 0; b < bindCandidates.Length; b++)
            {
                IntPtr testTex = IntPtr.Zero;
                IntPtr testView = IntPtr.Zero;
                try
                {
                    var td = new D3D11_TEXTURE2D_DESC
                    {
                        Width = _texWidth,
                        Height = _texHeight,
                        MipLevels = 1,
                        ArraySize = 1,
                        Format = nv12Format,
                        SampleDesc = new DXGI_SAMPLE_DESC { Count = 1, Quality = 0 },
                        Usage = D3D11_USAGE_DEFAULT,
                        BindFlags = bindCandidates[b],
                        CPUAccessFlags = 0,
                        MiscFlags = 0
                    };
                    if (fnCreateTex(_d3dDevicePtr, ref td, IntPtr.Zero, out testTex) >= 0 && testTex != IntPtr.Zero)
                    {
                        var ivd = new D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC
                        {
                            FourCC = 0,
                            ViewDimension = D3D11_VPIV_DIMENSION_TEXTURE2D,
                            MipSlice = 0,
                            ArraySlice = 0
                        };
                        if (fnCreateInView(_videoDevicePtr, testTex, _vpEnumPtr, ref ivd, out testView) >= 0 && testView != IntPtr.Zero)
                        {
                            chosenBind = bindCandidates[b];
                            _ringTex[0] = testTex;
                            _ringInView[0] = testView;
                            testTex = IntPtr.Zero;
                            testView = IntPtr.Zero;
                            probeOk = true;
                            break;
                        }
                    }
                }
                finally
                {
                    SafeRelease(ref testView);
                    SafeRelease(ref testTex);
                }
            }

            if (!probeOk)
            {
                LastError = "Failed to allocate NV12 GPU ring texture / VideoProcessorInputView";
                return false;
            }

            // Allocate remaining ring slots (1..RingCapacity-1)
            for (int i = 1; i < RingCapacity; i++)
            {
                var td = new D3D11_TEXTURE2D_DESC
                {
                    Width = _texWidth,
                    Height = _texHeight,
                    MipLevels = 1,
                    ArraySize = 1,
                    Format = nv12Format,
                    SampleDesc = new DXGI_SAMPLE_DESC { Count = 1, Quality = 0 },
                    Usage = D3D11_USAGE_DEFAULT,
                    BindFlags = chosenBind,
                    CPUAccessFlags = 0,
                    MiscFlags = 0
                };
                hr = fnCreateTex(_d3dDevicePtr, ref td, IntPtr.Zero, out _ringTex[i]);
                if (hr < 0 || _ringTex[i] == IntPtr.Zero)
                {
                    LastError = "CreateTexture2D ring slot " + i + " failed: 0x" + hr.ToString("X8");
                    return false;
                }

                var ivd = new D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC
                {
                    FourCC = 0,
                    ViewDimension = D3D11_VPIV_DIMENSION_TEXTURE2D,
                    MipSlice = 0,
                    ArraySlice = 0
                };
                hr = fnCreateInView(_videoDevicePtr, _ringTex[i], _vpEnumPtr, ref ivd, out _ringInView[i]);
                if (hr < 0 || _ringInView[i] == IntPtr.Zero)
                {
                    LastError = "CreateVideoProcessorInputView ring slot " + i + " failed: 0x" + hr.ToString("X8");
                    return false;
                }
            }

            _vpConfigDirty = true;
            return true;
        }

        private static bool ExtractDxgiTexture(IntPtr samplePtr, out IntPtr texPtr, out uint subresourceIdx)
        {
            texPtr = IntPtr.Zero;
            subresourceIdx = 0;
            IntPtr mediaBufPtr = IntPtr.Zero;
            IntPtr dxgiBufPtr = IntPtr.Zero;
            try
            {
                var fnGetBuf = GetVtbl<Sample_GetBufferByIndexDelegate>(samplePtr, 40);
                int hr = fnGetBuf(samplePtr, 0, out mediaBufPtr);
                if (hr < 0 || mediaBufPtr == IntPtr.Zero)
                {
                    var fnContig = GetVtbl<Sample_ConvertToContiguousBufferDelegate>(samplePtr, 41);
                    hr = fnContig(samplePtr, out mediaBufPtr);
                }
                if (hr < 0 || mediaBufPtr == IntPtr.Zero) return false;

                Guid iidDxgiBuf = IID_IMFDXGIBuffer;
                hr = Marshal.QueryInterface(mediaBufPtr, ref iidDxgiBuf, out dxgiBufPtr);
                if (hr < 0 || dxgiBufPtr == IntPtr.Zero) return false;

                var fnGetRes = GetVtbl<DXGIBuffer_GetResourceDelegate>(dxgiBufPtr, 3);
                Guid iidTex2D = IID_ID3D11Texture2D;
                hr = fnGetRes(dxgiBufPtr, ref iidTex2D, out texPtr);
                if (hr < 0 || texPtr == IntPtr.Zero) return false;

                var fnGetSub = GetVtbl<DXGIBuffer_GetSubresourceIndexDelegate>(dxgiBufPtr, 4);
                hr = fnGetSub(dxgiBufPtr, out subresourceIdx);
                if (hr < 0)
                {
                    SafeRelease(ref texPtr);
                    return false;
                }
                return true;
            }
            finally
            {
                SafeRelease(ref dxgiBufPtr);
                SafeRelease(ref mediaBufPtr);
            }
        }

        private void DecoderLoop()
        {
            try
            {
                while (!_stopRequested)
                {
                    if (_paused)
                    {
                        _playEvent.Wait();
                        if (_stopRequested) break;
                    }

                    // Handle user/sync seek request cleanly on decoder thread
                    if (_seekRequested)
                    {
                        double targetSec = Volatile.Read(ref _seekTargetSec);
                        _seekRequested = false;
                        PerformSeekOnDecoderThread(targetSec, false);
                        continue;
                    }

                    // Wait if 5-slot GPU ring buffer is full
                    int writeIdx;
                    int decodeEpoch;
                    lock (_ringLock)
                    {
                        while (!_stopRequested && !_paused && !_seekRequested && _ringCount >= RingCapacity)
                        {
                            Monitor.Wait(_ringLock, 50);
                        }
                        if (_stopRequested) break;
                        if (_paused || _seekRequested) continue;
                        writeIdx = _ringTail;
                        decodeEpoch = _ringEpoch;
                    }

                    // Decode next hardware NV12 frame
                    uint actualIdx, flags;
                    long tsHns;
                    IntPtr samplePtr = IntPtr.Zero;
                    int hr;
                    lock (_readerLock)
                    {
                        if (_stopRequested || _sourceReaderPtr == IntPtr.Zero) break;
                        hr = _fnReadSample(_sourceReaderPtr, MF_SOURCE_READER_FIRST_VIDEO_STREAM, 0, out actualIdx, out flags, out tsHns, out samplePtr);
                    }

                    if (hr < 0 || (flags & MF_SOURCE_READERF_ERROR) != 0)
                    {
                        SafeRelease(ref samplePtr);
                        Thread.Sleep(15);
                        continue;
                    }

                    if ((flags & MF_SOURCE_READERF_CURRENTMEDIATYPECHANGED) != 0)
                    {
                        lock (_readerLock)
                        {
                            if (!_stopRequested && _sourceReaderPtr != IntPtr.Zero)
                                ReadNegotiatedMediaType();
                        }
                    }

                    bool hitEof = (flags & MF_SOURCE_READERF_ENDOFSTREAM) != 0;
                    bool hitLoopEnd = (_loopEndHns > 0 && samplePtr != IntPtr.Zero && tsHns >= _loopEndHns);

                    if (hitEof || hitLoopEnd)
                    {
                        // Release skipped tail frame (n=630 duplicates n=0) and wrap seamlessly to 0
                        // while Presenter continues draining the 4-5 buffered frames!
                        SafeRelease(ref samplePtr);
                        PerformSeekOnDecoderThread(0.0, true);
                        continue;
                    }

                    if (samplePtr == IntPtr.Zero)
                        continue;

                    bool copied = false;
                    try
                    {
                        IntPtr srcTexPtr;
                        uint subIdx;
                        if (ExtractDxgiTexture(samplePtr, out srcTexPtr, out subIdx))
                        {
                            try
                            {
                                lock (_d3dCtxLock)
                                {
                                    if (!_stopRequested && _ringTex[writeIdx] != IntPtr.Zero)
                                    {
                                        _fnCopySubresourceRegion(_d3dCtxPtr, _ringTex[writeIdx], 0, 0, 0, 0, srcTexPtr, subIdx, IntPtr.Zero);
                                        copied = true;
                                    }
                                }
                            }
                            finally
                            {
                                SafeRelease(ref srcTexPtr);
                            }
                        }
                    }
                    finally
                    {
                        // Release sample IMMEDIATELY so DXVA DPB pool NEVER starves!
                        SafeRelease(ref samplePtr);
                    }

                    if (copied)
                    {
                        lock (_ringLock)
                        {
                            // Guard against concurrent flush from a SeekTo
                            if (!_seekRequested && decodeEpoch == _ringEpoch && _ringTail == writeIdx && _ringCount < RingCapacity)
                            {
                                _ringPtsSec[writeIdx] = Math.Max(0.0, tsHns / 10000000.0);
                                _ringTail = (_ringTail + 1) % RingCapacity;
                                _ringCount++;
                                Monitor.PulseAll(_ringLock);
                            }
                        }
                    }
                }
            }
            catch (Exception ex) { LastError = "DecoderLoop: " + ex.Message; }
        }

        private void PerformSeekOnDecoderThread(double targetSec, bool isLoopWrap)
        {
            long t0 = Stopwatch.GetTimestamp();
            long targetHns = Math.Max(0L, (long)Math.Round(targetSec * 10000000.0));
            Guid guidNull = Guid.Empty;
            var pv = new PROPVARIANT { vt = 20 /* VT_I8 */, val = targetHns };

            lock (_readerLock)
            {
                if (_stopRequested || _sourceReaderPtr == IntPtr.Zero) return;
                _fnSetCurrentPosition(_sourceReaderPtr, ref guidNull, ref pv);
            }

            double seekMs = (Stopwatch.GetTimestamp() - t0) * 1000.0 / Stopwatch.Frequency;
            Volatile.Write(ref _lastSeekMs, seekMs);
            if (seekMs > Volatile.Read(ref _maxSeekMs))
            {
                Volatile.Write(ref _maxSeekMs, seekMs);
            }
            if (isLoopWrap)
            {
                Interlocked.Increment(ref _loopWrapCount);
            }
            else
            {
                Volatile.Write(ref _currentTimeSec, targetSec);
            }
        }

        private void PresenterLoop()
        {
            IntPtr[] waitHandles = { _hTimer, _hPresenterWakeEvent };
            long nextPresentTicks = Stopwatch.GetTimestamp() + _frameDurationQpcTicks;
            long maxLagTicks = Math.Max(_frameDurationQpcTicks * 4, (long)(0.250 * Stopwatch.Frequency));

            try
            {
                while (!_stopRequested)
                {
                    if (_paused)
                    {
                        _playEvent.Wait();
                        if (_stopRequested) break;
                        // Re-anchor cleanly on resume
                        nextPresentTicks = Stopwatch.GetTimestamp();
                    }

                    long now = Stopwatch.GetTimestamp();
                    if (now < nextPresentTicks)
                    {
                        long remTicks = nextPresentTicks - now;
                        long remHns = (long)(remTicks * 10000000.0 / Stopwatch.Frequency);
                        if (remHns > 2500) // > 0.25 ms
                        {
                            if (_stopRequested) break;
                            if (_paused) continue;
                            long dueTime = -remHns;
                            if (SetWaitableTimer(_hTimer, ref dueTime, 0, IntPtr.Zero, IntPtr.Zero, false))
                            {
                                if (_stopRequested) break;
                                if (_paused) continue;
                                WaitForMultipleObjects(2, waitHandles, false, INFINITE);
                                if (_stopRequested) break;
                                if (_paused) continue;
                            }
                        }
                    }

                    // Pop next ready NV12 frame from ring buffer
                    int readIdx = -1;
                    int presentEpoch = 0;
                    double framePts = 0.0;
                    lock (_ringLock)
                    {
                        if (_ringCount == 0)
                        {
                            // Ring underrun (e.g. right after manual seek): wait briefly for decoder
                            if (!_paused && !_stopRequested)
                            {
                                Interlocked.Increment(ref _ringUnderrunCount);
                                Monitor.Wait(_ringLock, 50);
                            }
                        }
                        if (_ringCount > 0 && !_stopRequested && !_paused)
                        {
                            readIdx = _ringHead;
                            presentEpoch = _ringEpoch;
                            framePts = _ringPtsSec[readIdx];
                        }
                    }

                    if (readIdx < 0)
                    {
                        if (!_paused)
                        {
                            // Re-anchor if we stalled waiting for decoder
                            nextPresentTicks = Stopwatch.GetTimestamp() + _frameDurationQpcTicks;
                        }
                        continue;
                    }

                    // GPU VideoProcessorBlt (NV12 -> BGRA SwapChain Backbuffer) + Present(0, 0)
                    bool presented = false;
                    lock (_d3dCtxLock)
                    {
                        if (!_stopRequested && !_disposed)
                        {
                            presented = PresentSlotLocked(readIdx);
                        }
                    }

                    // Release ring slot back to Decoder immediately (only if ring epoch matches)
                    bool epochMatched = false;
                    lock (_ringLock)
                    {
                        if (presentEpoch == _ringEpoch && _ringCount > 0 && _ringHead == readIdx)
                        {
                            _ringHead = (_ringHead + 1) % RingCapacity;
                            _ringCount--;
                            epochMatched = true;
                            Monitor.PulseAll(_ringLock);
                        }
                    }

                    if (presented)
                    {
                        if (epochMatched)
                        {
                            Volatile.Write(ref _currentTimeSec, framePts);
                        }
                        Interlocked.Increment(ref _presentedFrameCount);
                    }

                    // Advance drift-free QPC schedule
                    nextPresentTicks += _frameDurationQpcTicks;
                    long after = Stopwatch.GetTimestamp();
                    if (after - nextPresentTicks > maxLagTicks)
                    {
                        // Re-anchor cleanly after OS sleep / debugger pause / >250ms hiccup
                        nextPresentTicks = after + _frameDurationQpcTicks;
                    }
                }
            }
            catch (Exception ex) { LastError = "PresenterLoop: " + ex.Message; }
        }

        private bool EnsureOutputViewLocked()
        {
            if (_vpOutputViewPtr != IntPtr.Zero) return true;
            if (_swapChainPtr == IntPtr.Zero || _videoDevicePtr == IntPtr.Zero || _vpEnumPtr == IntPtr.Zero) return false;

            IntPtr backBufPtr = IntPtr.Zero;
            try
            {
                Guid iidTex2D = IID_ID3D11Texture2D;
                int hr = _fnSwapChainGetBuffer(_swapChainPtr, 0, ref iidTex2D, out backBufPtr);
                if (hr < 0 || backBufPtr == IntPtr.Zero) return false;

                var ovd = new D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC
                {
                    ViewDimension = D3D11_VPOV_DIMENSION_TEXTURE2D,
                    MipSlice = 0,
                    FirstArraySlice = 0,
                    ArraySize = 0
                };
                var fnCreateOutView = GetVtbl<VideoDevice_CreateVideoProcessorOutputViewDelegate>(_videoDevicePtr, 9);
                hr = fnCreateOutView(_videoDevicePtr, backBufPtr, _vpEnumPtr, ref ovd, out _vpOutputViewPtr);
                return hr >= 0 && _vpOutputViewPtr != IntPtr.Zero;
            }
            finally
            {
                SafeRelease(ref backBufPtr);
            }
        }

        private void ApplyVideoProcessorConfigLocked()
        {
            if (!_vpConfigDirty || _vpPtr == IntPtr.Zero || _videoCtxPtr == IntPtr.Zero) return;

            // Input stream color space (BT.709/BT.601 + studio 16-235 or full 0-255)
            var inCs = D3D11_VIDEO_PROCESSOR_COLOR_SPACE.Create(
                usage: 0,
                rgbRange: 0,
                ycbcrMatrix: _isBt709 ? 1u : 0u,
                xvYcc: 0,
                nominalRange: _isFullRange ? 2u : 1u);
            _fnSetStreamColorSpace(_videoCtxPtr, _vpPtr, 0, ref inCs);

            // Output BGRA color space (full range 0-255) & opaque alpha fill (Alpha=255 for DComp PREMULTIPLIED/IGNORE)
            var outCs = D3D11_VIDEO_PROCESSOR_COLOR_SPACE.Create(
                usage: 0,
                rgbRange: 0,
                ycbcrMatrix: 1,
                xvYcc: 0,
                nominalRange: 2);
            _fnSetOutputColorSpace(_videoCtxPtr, _vpPtr, ref outCs);
            _fnSetOutputAlphaFillMode(_videoCtxPtr, _vpPtr, 0 /* D3D11_VIDEO_PROCESSOR_ALPHA_FILL_MODE_OPAQUE */, 0);

            // Disable driver auto-processing enhancements (zero extra GPU shaders, exact reference colors)
            _fnSetStreamAutoProcessingMode(_videoCtxPtr, _vpPtr, 0, 0);

            // Center-cropped aspect-ratio cover rect inside displayAperture
            int apL = _displayAperture.Left;
            int apT = _displayAperture.Top;
            int apW = Math.Max(1, _displayAperture.Width);
            int apH = Math.Max(1, _displayAperture.Height);
            int dstW = Math.Max(1, _targetW);
            int dstH = Math.Max(1, _targetH);

            double monAspect = (double)dstW / dstH;
            double vidAspect = (double)apW / apH;

            int srcL = apL, srcT = apT, srcR = apL + apW, srcB = apT + apH;
            if (vidAspect > monAspect + 1e-4)
            {
                int keepW = Math.Max(1, (int)Math.Round(apH * monAspect));
                int margin = Math.Max(0, (apW - keepW) / 2);
                srcL = apL + margin;
                srcR = Math.Min(apL + apW, srcL + keepW);
            }
            else if (vidAspect < monAspect - 1e-4)
            {
                int keepH = Math.Max(1, (int)Math.Round(apW / monAspect));
                int margin = Math.Max(0, (apH - keepH) / 2);
                srcT = apT + margin;
                srcB = Math.Min(apT + apH, srcT + keepH);
            }

            var srcRect = new Native.RECT { Left = srcL, Top = srcT, Right = srcR, Bottom = srcB };
            var dstRect = new Native.RECT { Left = 0, Top = 0, Right = dstW, Bottom = dstH };

            _fnSetStreamSourceRect(_videoCtxPtr, _vpPtr, 0, 1, ref srcRect);
            _fnSetStreamDestRect(_videoCtxPtr, _vpPtr, 0, 1, ref dstRect);
            _fnSetOutputTargetRect(_videoCtxPtr, _vpPtr, 1, ref dstRect);

            _vpConfigDirty = false;
        }

        private bool PresentSlotLocked(int slotIdx)
        {
            if (_swapChainPtr == IntPtr.Zero || _vpPtr == IntPtr.Zero || _ringInView[slotIdx] == IntPtr.Zero)
                return false;

            if (!EnsureOutputViewLocked())
                return false;

            ApplyVideoProcessorConfigLocked();

            uint frameIdx = _vpOutputFrameIndex++;
            var stream = new D3D11_VIDEO_PROCESSOR_STREAM
            {
                Enable = 1,
                OutputIndex = 0,
                InputFrameOrField = frameIdx,
                PastFrames = 0,
                FutureFrames = 0,
                ppPastSurfaces = IntPtr.Zero,
                pInputSurface = _ringInView[slotIdx],
                ppFutureSurfaces = IntPtr.Zero,
                ppPastSurfacesRight = IntPtr.Zero,
                pInputSurfaceRight = IntPtr.Zero,
                ppFutureSurfacesRight = IntPtr.Zero
            };

            int hr = _fnVideoProcessorBlt(_videoCtxPtr, _vpPtr, _vpOutputViewPtr, frameIdx, 1, ref stream);
            if (hr < 0) { LastError = "VideoProcessorBlt failed: 0x" + hr.ToString("X8"); return false; }

            _lastPresentedSlot = slotIdx;
            hr = _fnSwapChainPresent(_swapChainPtr, 0, 0);
            if (hr < 0) { LastError = "SwapChain.Present failed: 0x" + hr.ToString("X8"); return false; }
            return true;
        }

        public void SetPaused(bool paused)
        {
            if (_disposed || _paused == paused) return;
            _paused = paused;
            if (paused)
            {
                _playEvent.Reset();
                // Cancel timer BEFORE setting wake event so WaitForMultipleObjects can never hang
                if (_hTimer != IntPtr.Zero) { try { CancelWaitableTimer(_hTimer); } catch { } }
                if (_hPresenterWakeEvent != IntPtr.Zero) { try { SetEvent(_hPresenterWakeEvent); } catch { } }
                lock (_ringLock) { Monitor.PulseAll(_ringLock); }
            }
            else
            {
                _playEvent.Set();
                // Signal auto-reset wake event (never ResetEvent) so any in-flight wait wakes cleanly
                if (_hPresenterWakeEvent != IntPtr.Zero) { try { SetEvent(_hPresenterWakeEvent); } catch { } }
                lock (_ringLock) { Monitor.PulseAll(_ringLock); }
            }
        }

        public void SeekTo(double seconds)
        {
            if (_disposed || double.IsNaN(seconds) || double.IsInfinity(seconds)) return;
            double dur = _durationSec;
            double activeDur = (_bakedOverlapSec > 0.05 && dur > _bakedOverlapSec + 0.5) ? (dur - _bakedOverlapSec) : dur;
            double target = seconds;
            if (activeDur > 0.1)
            {
                target = target % activeDur;
                if (target < 0) target += activeDur;
                if (target >= activeDur - 0.05) target = 0.0;
            }
            else if (target < 0)
            {
                target = 0.0;
            }

            Volatile.Write(ref _seekTargetSec, target);
            _seekRequested = true;

            lock (_d3dCtxLock)
            {
                _lastPresentedSlot = -1;
            }

            // Flush ring buffer & bump epoch so in-flight pre-seek frames never pop post-seek slots
            lock (_ringLock)
            {
                _ringEpoch++;
                _ringHead = 0;
                _ringTail = 0;
                _ringCount = 0;
                Monitor.PulseAll(_ringLock);
            }
        }

        public void Resize(int width, int height)
        {
            if (_disposed) return;
            int w = Math.Max(1, width);
            int h = Math.Max(1, height);
            if (w == _targetW && h == _targetH) return;

            lock (_d3dCtxLock)
            {
                if (_disposed || _swapChainPtr == IntPtr.Zero) return;
                SafeRelease(ref _vpOutputViewPtr);
                // Flush deferred D3D11 command-buffer refs to backbuffer before ResizeBuffers
                if (_fnFlushCtx != null) _fnFlushCtx(_d3dCtxPtr);
                var fnResize = GetVtbl<SwapChain_ResizeBuffersDelegate>(_swapChainPtr, 13);
                int hr = fnResize(_swapChainPtr, 0, (uint)w, (uint)h, DXGI_FORMAT_UNKNOWN, 0);
                if (hr >= 0)
                {
                    _targetW = w;
                    _targetH = h;
                    _vpConfigDirty = true;
                    // Repaint last frame if resized while paused so desktop wallpaper never blanks
                    if (_paused && _lastPresentedSlot >= 0 && _lastPresentedSlot < RingCapacity && _ringInView[_lastPresentedSlot] != IntPtr.Zero)
                    {
                        PresentSlotLocked(_lastPresentedSlot);
                    }
                }
            }
        }

        /// <summary>
        /// Diagnostic/test-only helper: copies the current SwapChain backbuffer (BGRA8) to a CPU staging texture.
        /// Never called during normal playback.
        /// </summary>
        internal bool TryReadbackBackbufferBgra(out byte[] bgra, out int width, out int height)
        {
            bgra = null;
            width = 0;
            height = 0;
            if (_disposed || _swapChainPtr == IntPtr.Zero) return false;

            lock (_d3dCtxLock)
            {
                if (_disposed || _swapChainPtr == IntPtr.Zero) return false;
                IntPtr backBufPtr = IntPtr.Zero;
                IntPtr stagingPtr = IntPtr.Zero;
                try
                {
                    if (!EnsureOutputViewLocked()) return false;
                    if (_lastPresentedSlot >= 0 && _lastPresentedSlot < RingCapacity && _ringInView[_lastPresentedSlot] != IntPtr.Zero)
                    {
                        ApplyVideoProcessorConfigLocked();
                        uint fi = _vpOutputFrameIndex++;
                        var stream = new D3D11_VIDEO_PROCESSOR_STREAM
                        {
                            Enable = 1,
                            InputFrameOrField = fi,
                            pInputSurface = _ringInView[_lastPresentedSlot]
                        };
                        _fnVideoProcessorBlt(_videoCtxPtr, _vpPtr, _vpOutputViewPtr, fi, 1, ref stream);
                    }

                    Guid iidTex2D = IID_ID3D11Texture2D;
                    int hr = _fnSwapChainGetBuffer(_swapChainPtr, 0, ref iidTex2D, out backBufPtr);
                    if (hr < 0 || backBufPtr == IntPtr.Zero) return false;

                    var fnGetDesc = GetVtbl<D3D11Texture2D_GetDescDelegate>(backBufPtr, 10);
                    D3D11_TEXTURE2D_DESC desc;
                    fnGetDesc(backBufPtr, out desc);

                    var stagingDesc = new D3D11_TEXTURE2D_DESC
                    {
                        Width = desc.Width,
                        Height = desc.Height,
                        MipLevels = 1,
                        ArraySize = 1,
                        Format = desc.Format,
                        SampleDesc = new DXGI_SAMPLE_DESC { Count = 1, Quality = 0 },
                        Usage = D3D11_USAGE_STAGING,
                        BindFlags = 0,
                        CPUAccessFlags = D3D11_CPU_ACCESS_READ,
                        MiscFlags = 0
                    };

                    var fnCreateTex = GetVtbl<D3D11Device_CreateTexture2DDelegate>(_d3dDevicePtr, 5);
                    hr = fnCreateTex(_d3dDevicePtr, ref stagingDesc, IntPtr.Zero, out stagingPtr);
                    if (hr < 0 || stagingPtr == IntPtr.Zero) return false;

                    var fnCopyRes = GetVtbl<D3D11Ctx_CopyResourceDelegate>(_d3dCtxPtr, 47);
                    fnCopyRes(_d3dCtxPtr, stagingPtr, backBufPtr);

                    var fnMap = GetVtbl<D3D11Ctx_MapDelegate>(_d3dCtxPtr, 14);
                    var fnUnmap = GetVtbl<D3D11Ctx_UnmapDelegate>(_d3dCtxPtr, 15);
                    D3D11_MAPPED_SUBRESOURCE mapped;
                    hr = fnMap(_d3dCtxPtr, stagingPtr, 0, D3D11_MAP_READ, 0, out mapped);
                    if (hr < 0 || mapped.pData == IntPtr.Zero) return false;

                    try
                    {
                        int w = (int)desc.Width;
                        int h = (int)desc.Height;
                        int rowBytes = w * 4;
                        byte[] result = new byte[rowBytes * h];
                        for (int y = 0; y < h; y++)
                        {
                            IntPtr srcRow = IntPtr.Add(mapped.pData, (int)(y * mapped.RowPitch));
                            Marshal.Copy(srcRow, result, y * rowBytes, rowBytes);
                        }
                        bgra = result;
                        width = w;
                        height = h;
                        return true;
                    }
                    finally
                    {
                        fnUnmap(_d3dCtxPtr, stagingPtr, 0);
                    }
                }
                finally
                {
                    SafeRelease(ref stagingPtr);
                    SafeRelease(ref backBufPtr);
                }
            }
        }

        public void Dispose()
        {
            if (_disposed) return;
            _disposed = true;
            _stopRequested = true;
            IsHardwareDxvaActive = false;

            // Wake both threads immediately
            _playEvent.Set();
            if (_hTimer != IntPtr.Zero) { try { CancelWaitableTimer(_hTimer); } catch { } }
            if (_hPresenterWakeEvent != IntPtr.Zero) { try { SetEvent(_hPresenterWakeEvent); } catch { } }
            lock (_ringLock) { Monitor.PulseAll(_ringLock); }

            // Wait cleanly for worker threads to exit
            try { if (_presenterThread != null && _presenterThread.IsAlive) _presenterThread.Join(1500); } catch { }
            try { if (_decoderThread != null && _decoderThread.IsAlive) _decoderThread.Join(1500); } catch { }
            _presenterThread = null;
            _decoderThread = null;

            // Close Win32 wait handles
            if (_hTimer != IntPtr.Zero) { try { Native.CloseHandle(_hTimer); } catch { } _hTimer = IntPtr.Zero; }
            if (_hPresenterWakeEvent != IntPtr.Zero) { try { Native.CloseHandle(_hPresenterWakeEvent); } catch { } _hPresenterWakeEvent = IntPtr.Zero; }
            try { _playEvent.Dispose(); } catch { }

            // Detach DComp visual cleanly
            try
            {
                if (_videoVisual != null)
                {
                    try { _videoVisual.SetContent(null); } catch { }
                    if (_rootVisual != null) { try { _rootVisual.RemoveVisual(_videoVisual); } catch { } }
                    if (_dcompDevice != null) { try { _dcompDevice.Commit(); } catch { } }
                    try { Marshal.ReleaseComObject(_videoVisual); } catch { }
                    _videoVisual = null;
                }
            }
            catch { _videoVisual = null; }

            // Release COM resources in reverse dependency order
            lock (_readerLock)
            {
                SafeRelease(ref _sourceReaderPtr);
            }

            lock (_d3dCtxLock)
            {
                _lastPresentedSlot = -1;
                SafeRelease(ref _vpOutputViewPtr);
                for (int i = 0; i < RingCapacity; i++)
                {
                    SafeRelease(ref _ringInView[i]);
                    SafeRelease(ref _ringTex[i]);
                }
                SafeRelease(ref _vpPtr);
                SafeRelease(ref _vpEnumPtr);
                SafeRelease(ref _videoCtxPtr);
                SafeRelease(ref _videoDevicePtr);

                if (_swapChainComObj != null)
                {
                    try { Marshal.ReleaseComObject(_swapChainComObj); } catch { }
                    _swapChainComObj = null;
                }
                SafeRelease(ref _swapChainPtr);

                // Release our AddRef'd borrows of D3D11 context & device
                SafeRelease(ref _d3dCtxPtr);
                SafeRelease(ref _d3dDevicePtr);
            }

            _dxgiMgr = null;
            _dcompDevice = null;
            _rootVisual = null;
        }
    }
}
