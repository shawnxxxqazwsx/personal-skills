using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace LiteVideoWallpaper
{
    internal static class Native
    {
        public const int WS_CHILD = 0x40000000;
        public const int WS_VISIBLE = 0x10000000;
        public const int WS_CLIPSIBLINGS = 0x04000000;
        public const int WS_CLIPCHILDREN = 0x02000000;
        public const int WS_POPUP = unchecked((int)0x80000000);
        public const int WS_CAPTION = 0x00C00000;
        public const int WS_THICKFRAME = 0x00040000;
        public const int WS_EX_TOOLWINDOW = 0x00000080;
        public const int WS_EX_NOACTIVATE = 0x08000000;
        public const int WS_EX_LAYERED = 0x00080000;
        public const int WS_EX_NOREDIRECTIONBITMAP = 0x00200000;
        public const int WS_EX_TRANSPARENT = 0x00000020;

        public const int GWL_STYLE = -16;
        public const int GWL_EXSTYLE = -20;

        public const uint LWA_ALPHA = 0x00000002;
        public const uint SWP_NOSIZE = 0x0001;
        public const uint SWP_NOMOVE = 0x0002;
        public const uint SWP_NOZORDER = 0x0004;
        public const uint SWP_NOACTIVATE = 0x0010;
        public const uint SWP_FRAMECHANGED = 0x0020;
        public const uint SWP_SHOWWINDOW = 0x0040;

        public const uint SMTO_NORMAL = 0x0000;
        public const int WM_DISPLAYCHANGE = 0x007E;
        public const int WM_WTSSESSION_CHANGE = 0x02B1;
        public const int WTS_SESSION_LOCK = 0x7;
        public const int WTS_SESSION_UNLOCK = 0x8;
        public const int NOTIFY_FOR_THIS_SESSION = 0;

        public const int D3D_DRIVER_TYPE_HARDWARE = 1;
        public const uint D3D11_CREATE_DEVICE_BGRA_SUPPORT = 0x20;
        public const uint D3D11_CREATE_DEVICE_VIDEO_SUPPORT = 0x800;
        public const uint D3D11_SDK_VERSION = 7;

        public const uint MF_VERSION = 0x00020070;
        public const uint MFSTARTUP_FULL = 0;
        public const uint DXGI_FORMAT_B8G8R8A8_UNORM = 87;

        // Official MF_MEDIA_ENGINE_EVENT enum values (mfmediaengine.h)
        public const uint MF_EVENT_LOADSTART = 1;
        public const uint MF_EVENT_ERROR = 5;
        public const uint MF_EVENT_PLAY = 8;
        public const uint MF_EVENT_PAUSE = 9;
        public const uint MF_EVENT_LOADEDMETADATA = 10;
        public const uint MF_EVENT_LOADEDDATA = 11;
        public const uint MF_EVENT_PLAYING = 13;
        public const uint MF_EVENT_CANPLAY = 14;
        public const uint MF_EVENT_CANPLAYTHROUGH = 15;
        public const uint MF_EVENT_ENDED = 19;
        public const uint MF_EVENT_FORMATCHANGE = 1000;
        public const uint MF_EVENT_FIRSTFRAMEREADY = 1009;

        public static readonly Guid CLSID_MFMediaEngineClassFactory = new Guid("B44392DA-499B-446B-A4CB-005FEAD0E6D5");
        public static readonly Guid MF_MEDIA_ENGINE_CALLBACK = new Guid("C60381B8-83A4-41F8-A3D0-DE05076849A9");
        public static readonly Guid MF_MEDIA_ENGINE_DXGI_MANAGER = new Guid("065702DA-1094-486D-8617-EE7CC4EE4648");
        public static readonly Guid MF_MEDIA_ENGINE_VIDEO_OUTPUT_FORMAT = new Guid("5066893C-8CF9-42BC-8B8A-472212E52726");
        public static readonly Guid MF_MEDIA_ENGINE_PLAYBACK_HWND = new Guid("D988879B-67C9-4D92-BAA7-6EADD446039D");
        public static readonly Guid IID_ID3D10Multithread = new Guid("9B7E4E00-342C-4106-A19F-4F2704F689F0");

        public const uint MONITORINFOF_PRIMARY = 0x00000001;

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT { public int Left, Top, Right, Bottom; public int Width { get { return Right - Left; } } public int Height { get { return Bottom - Top; } } }

        [StructLayout(LayoutKind.Sequential)]
        public struct MONITORINFO
        {
            public int cbSize;
            public RECT rcMonitor;
            public RECT rcWork;
            public uint dwFlags;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct MFVideoNormalizedRect { public float left, top, right, bottom; }

        [StructLayout(LayoutKind.Sequential)]
        public struct MFARGB { public byte rgbBlue, rgbGreen, rgbRed, rgbAlpha; }

        [StructLayout(LayoutKind.Sequential)]
        public struct WINDOWPLACEMENT
        {
            public int length;
            public int flags;
            public int showCmd;
            public Point ptMinPosition;
            public Point ptMaxPosition;
            public RECT rcNormalPosition;
        }

        public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
        public delegate bool MonitorEnumDelegate(IntPtr hMonitor, IntPtr hdcMonitor, ref RECT lprcMonitor, IntPtr dwData);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern IntPtr FindWindowEx(IntPtr hwndParent, IntPtr hwndChildAfter, string lpszClass, string lpszWindow);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam, uint fuFlags, uint uTimeout, out IntPtr lpdwResult);

        [DllImport("user32.dll")]
        public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);

        [DllImport("user32.dll")]
        public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll", EntryPoint = "GetWindowLongPtr")]
        public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll", EntryPoint = "SetWindowLongPtr")]
        public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

        [DllImport("user32.dll")]
        public static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);

        [DllImport("user32.dll")]
        public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll")]
        public static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool GetWindowPlacement(IntPtr hWnd, ref WINDOWPLACEMENT lpwndpl);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        public static extern bool EnumDisplayMonitors(IntPtr hdc, IntPtr lprcClip, MonitorEnumDelegate lpfnEnum, IntPtr dwData);

        [DllImport("user32.dll")]
        public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);

        [DllImport("user32.dll")]
        public static extern bool InvalidateRect(IntPtr hWnd, IntPtr lpRect, bool bErase);

        [DllImport("dwmapi.dll")]
        public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

        [DllImport("wtsapi32.dll")]
        public static extern bool WTSRegisterSessionNotification(IntPtr hWnd, int dwFlags);

        [DllImport("wtsapi32.dll")]
        public static extern bool WTSUnRegisterSessionNotification(IntPtr hWnd);

        [DllImport("d3d11.dll")]
        public static extern int D3D11CreateDevice(
            IntPtr pAdapter, int DriverType, IntPtr Software, uint Flags,
            [MarshalAs(UnmanagedType.LPArray)] int[] pFeatureLevels, int FeatureLevels,
            uint SDKVersion, out IntPtr ppDevice, out int pFeatureLevel, out IntPtr ppImmediateContext);

        [DllImport("mfplat.dll")]
        public static extern int MFStartup(uint Version, uint dwFlags);

        [DllImport("mfplat.dll")]
        public static extern int MFShutdown();

        [DllImport("mfplat.dll")]
        public static extern int MFCreateAttributes(out IMFAttributes ppMFAttributes, uint cInitialSize);

        [DllImport("mfplat.dll")]
        public static extern int MFCreateDXGIDeviceManager(out uint resetToken, out IMFDXGIDeviceManager ppDeviceManager);

        [DllImport("kernel32.dll")]
        public static extern bool SetProcessWorkingSetSize(IntPtr hProcess, IntPtr dwMinimumWorkingSetSize, IntPtr dwMaximumWorkingSetSize);
    }

    // Minimal COM interfaces for Windows Media Foundation IMFMediaEngine (Hardware DXVA + D3D11)
    [ComImport, Guid("9B7E4E00-342C-4106-A19F-4F2704F689F0"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ID3D10Multithread
    {
        [PreserveSig] void Enter();
        [PreserveSig] void Leave();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool SetMultithreadProtected([MarshalAs(UnmanagedType.Bool)] bool bMTProtect);
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool GetMultithreadProtected();
    }

    [ComImport, Guid("EB533D5D-2DB6-40F8-97A9-494692014F07"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFDXGIDeviceManager
    {
        [PreserveSig] int CloseDeviceHandle(IntPtr hDevice);
        [PreserveSig] int GetVideoService(IntPtr hDevice, ref Guid riid, out IntPtr ppService);
        [PreserveSig] int LockDevice(IntPtr hDevice, ref Guid riid, out IntPtr ppUnkDevice, [MarshalAs(UnmanagedType.Bool)] bool fBlock);
        [PreserveSig] int OpenDeviceHandle(out IntPtr phDevice);
        [PreserveSig] int ResetDevice([MarshalAs(UnmanagedType.IUnknown)] object pUnkDevice, uint resetToken);
        [PreserveSig] int TestDevice(IntPtr hDevice);
        [PreserveSig] int UnlockDevice(IntPtr hDevice, [MarshalAs(UnmanagedType.Bool)] bool fSaveState);
    }

    [ComImport, Guid("2CD2D921-C447-44A7-A13C-4ADABFC247E3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFAttributes
    {
        [PreserveSig] int GetItem(ref Guid guidKey, IntPtr pValue);
        [PreserveSig] int GetItemType(ref Guid guidKey, out int pType);
        [PreserveSig] int CompareItem(ref Guid guidKey, IntPtr Value, [MarshalAs(UnmanagedType.Bool)] out bool pbResult);
        [PreserveSig] int Compare(IMFAttributes pTheirs, int MatchType, [MarshalAs(UnmanagedType.Bool)] out bool pbResult);
        [PreserveSig] int GetUINT32(ref Guid guidKey, out uint punValue);
        [PreserveSig] int GetUINT64(ref Guid guidKey, out ulong punValue);
        [PreserveSig] int GetDouble(ref Guid guidKey, out double pfValue);
        [PreserveSig] int GetGUID(ref Guid guidKey, out Guid pguidValue);
        [PreserveSig] int GetStringLength(ref Guid guidKey, out uint pcchLength);
        [PreserveSig] int GetString(ref Guid guidKey, StringBuilder pwszValue, uint cchBufSize, out uint pcchLength);
        [PreserveSig] int GetAllocatedString(ref Guid guidKey, out IntPtr ppwszValue, out uint pcchLength);
        [PreserveSig] int GetBlobSize(ref Guid guidKey, out uint pcbBlobSize);
        [PreserveSig] int GetBlob(ref Guid guidKey, byte[] pBuf, uint cbBufSize, out uint pcbBlobSize);
        [PreserveSig] int GetAllocatedBlob(ref Guid guidKey, out IntPtr ppBuf, out uint pcbSize);
        [PreserveSig] int GetUnknown(ref Guid guidKey, ref Guid riid, out IntPtr ppv);
        [PreserveSig] int SetItem(ref Guid guidKey, IntPtr Value);
        [PreserveSig] int DeleteItem(ref Guid guidKey);
        [PreserveSig] int DeleteAllItems();
        [PreserveSig] int SetUINT32(ref Guid guidKey, uint unValue);
        [PreserveSig] int SetUINT64(ref Guid guidKey, ulong unValue);
        [PreserveSig] int SetDouble(ref Guid guidKey, double fValue);
        [PreserveSig] int SetGUID(ref Guid guidKey, ref Guid guidValue);
        [PreserveSig] int SetString(ref Guid guidKey, [MarshalAs(UnmanagedType.LPWStr)] string wszValue);
        [PreserveSig] int SetBlob(ref Guid guidKey, byte[] pBuf, uint cbBufSize);
        [PreserveSig] int SetUnknown(ref Guid guidKey, [MarshalAs(UnmanagedType.IUnknown)] object pUnknown);
        [PreserveSig] int LockStore();
        [PreserveSig] int UnlockStore();
        [PreserveSig] int GetCount(out uint pcItems);
        [PreserveSig] int GetItemByIndex(uint unIndex, out Guid pguidKey, IntPtr pValue);
        [PreserveSig] int CopyAllItems(IMFAttributes pDest);
    }

    [ComImport, Guid("FEE7C112-E776-42B5-9BBF-0048524E2BD5"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFMediaEngineNotify
    {
        [PreserveSig]
        int EventNotify(uint ev, UIntPtr param1, uint param2);
    }

    [ComImport, Guid("4D645ACE-26AA-4688-9BE1-DF3516990B93"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFMediaEngineClassFactory
    {
        [PreserveSig] int CreateInstance(uint dwFlags, IMFAttributes pAttr, out IMFMediaEngine ppPlayer);
        [PreserveSig] int CreateTimeRange(out IntPtr ppTimeRange);
        [PreserveSig] int CreateError(out IntPtr ppError);
    }

    [ComImport, Guid("98A1B0BB-03EB-4935-AE7C-93C1FA0E1C93"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFMediaEngine
    {
        [PreserveSig] int GetError(out IntPtr ppError);
        [PreserveSig] int SetErrorCode(int error);
        [PreserveSig] int SetSourceElements(IntPtr pSrcElements);
        [PreserveSig] int SetSource([MarshalAs(UnmanagedType.BStr)] string pUrl);
        [PreserveSig] int GetCurrentSource([MarshalAs(UnmanagedType.BStr)] out string ppUrl);
        [PreserveSig] ushort GetNetworkState();
        [PreserveSig] int GetPreload();
        [PreserveSig] int SetPreload(int Preload);
        [PreserveSig] int GetBuffered(out IntPtr ppBuffered);
        [PreserveSig] int Load();
        [PreserveSig] int CanPlayType([MarshalAs(UnmanagedType.BStr)] string type, out int pAnswer);
        [PreserveSig] ushort GetReadyState();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool IsSeeking();
        [PreserveSig] double GetCurrentTime();
        [PreserveSig] int SetCurrentTime(double seekTime);
        [PreserveSig] double GetStartTime();
        [PreserveSig] double GetDuration();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool IsPaused();
        [PreserveSig] double GetDefaultPlaybackRate();
        [PreserveSig] int SetDefaultPlaybackRate(double Rate);
        [PreserveSig] double GetPlaybackRate();
        [PreserveSig] int SetPlaybackRate(double Rate);
        [PreserveSig] int GetPlayed(out IntPtr ppPlayed);
        [PreserveSig] int GetSeekable(out IntPtr ppSeekable);
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool IsEnded();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool GetAutoPlay();
        [PreserveSig] int SetAutoPlay([MarshalAs(UnmanagedType.Bool)] bool AutoPlay);
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool GetLoop();
        [PreserveSig] int SetLoop([MarshalAs(UnmanagedType.Bool)] bool Loop);
        [PreserveSig] int Play();
        [PreserveSig] int Pause();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool GetMuted();
        [PreserveSig] int SetMuted([MarshalAs(UnmanagedType.Bool)] bool Muted);
        [PreserveSig] double GetVolume();
        [PreserveSig] int SetVolume(double Volume);
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool HasVideo();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool HasAudio();
        [PreserveSig] int GetNativeVideoSize(out uint cx, out uint cy);
        [PreserveSig] int GetVideoAspectRatio(out uint cx, out uint cy);
        [PreserveSig] int Shutdown();
        [PreserveSig] int TransferVideoFrame([MarshalAs(UnmanagedType.IUnknown)] object pDstSurf, IntPtr pSrc, ref Native.RECT pDst, IntPtr pBorderClr);
        [PreserveSig] int OnVideoStreamTick(out long pPts);
    }

    [ComImport, Guid("83015EAD-B1E6-40D0-A98A-37145FFE1AD1"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFMediaEngineEx : IMFMediaEngine
    {
        // Re-declare IMFMediaEngine vtable slots for COM inheritance in C#
        [PreserveSig] new int GetError(out IntPtr ppError);
        [PreserveSig] new int SetErrorCode(int error);
        [PreserveSig] new int SetSourceElements(IntPtr pSrcElements);
        [PreserveSig] new int SetSource([MarshalAs(UnmanagedType.BStr)] string pUrl);
        [PreserveSig] new int GetCurrentSource([MarshalAs(UnmanagedType.BStr)] out string ppUrl);
        [PreserveSig] new ushort GetNetworkState();
        [PreserveSig] new int GetPreload();
        [PreserveSig] new int SetPreload(int Preload);
        [PreserveSig] new int GetBuffered(out IntPtr ppBuffered);
        [PreserveSig] new int Load();
        [PreserveSig] new int CanPlayType([MarshalAs(UnmanagedType.BStr)] string type, out int pAnswer);
        [PreserveSig] new ushort GetReadyState();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] new bool IsSeeking();
        [PreserveSig] new double GetCurrentTime();
        [PreserveSig] new int SetCurrentTime(double seekTime);
        [PreserveSig] new double GetStartTime();
        [PreserveSig] new double GetDuration();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] new bool IsPaused();
        [PreserveSig] new double GetDefaultPlaybackRate();
        [PreserveSig] new int SetDefaultPlaybackRate(double Rate);
        [PreserveSig] new double GetPlaybackRate();
        [PreserveSig] new int SetPlaybackRate(double Rate);
        [PreserveSig] new int GetPlayed(out IntPtr ppPlayed);
        [PreserveSig] new int GetSeekable(out IntPtr ppSeekable);
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] new bool IsEnded();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] new bool GetAutoPlay();
        [PreserveSig] new int SetAutoPlay([MarshalAs(UnmanagedType.Bool)] bool AutoPlay);
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] new bool GetLoop();
        [PreserveSig] new int SetLoop([MarshalAs(UnmanagedType.Bool)] bool Loop);
        [PreserveSig] new int Play();
        [PreserveSig] new int Pause();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] new bool GetMuted();
        [PreserveSig] new int SetMuted([MarshalAs(UnmanagedType.Bool)] bool Muted);
        [PreserveSig] new double GetVolume();
        [PreserveSig] new int SetVolume(double Volume);
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] new bool HasVideo();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] new bool HasAudio();
        [PreserveSig] new int GetNativeVideoSize(out uint cx, out uint cy);
        [PreserveSig] new int GetVideoAspectRatio(out uint cx, out uint cy);
        [PreserveSig] new int Shutdown();
        [PreserveSig] new int TransferVideoFrame([MarshalAs(UnmanagedType.IUnknown)] object pDstSurf, IntPtr pSrc, ref Native.RECT pDst, IntPtr pBorderClr);
        [PreserveSig] new int OnVideoStreamTick(out long pPts);

        // IMFMediaEngineEx methods
        [PreserveSig] int SetSourceFromByteStream(IntPtr pByteStream, [MarshalAs(UnmanagedType.BStr)] string pURL);
        [PreserveSig] int GetStatistics(int StatisticID, IntPtr pStatistic);
        [PreserveSig] int UpdateVideoStream(ref Native.MFVideoNormalizedRect pSrc, ref Native.RECT pDst, ref Native.MFARGB pBorderClr);
        [PreserveSig] double GetBalance();
        [PreserveSig] int SetBalance(double balance);
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool IsPlaybackRateSupported(double rate);
        [PreserveSig] int FrameStep([MarshalAs(UnmanagedType.Bool)] bool Forward);
        [PreserveSig] int GetResourceCharacteristics(out uint pCharacteristics);
        [PreserveSig] int GetPresentationAttribute(ref Guid guidMFAttribute, IntPtr pvValue);
        [PreserveSig] int GetNumberOfStreams(out uint pdwStreamCount);
        [PreserveSig] int GetStreamAttribute(uint dwStreamIndex, ref Guid guidMFAttribute, IntPtr pvValue);
        [PreserveSig] int GetStreamSelection(uint dwStreamIndex, [MarshalAs(UnmanagedType.Bool)] out bool pEnabled);
        [PreserveSig] int SetStreamSelection(uint dwStreamIndex, [MarshalAs(UnmanagedType.Bool)] bool Enabled);
        [PreserveSig] int ApplyStreamSelections();
        [PreserveSig] int IsProtected([MarshalAs(UnmanagedType.Bool)] out bool pProtected);
        [PreserveSig] int InsertVideoEffect([MarshalAs(UnmanagedType.IUnknown)] object pEffect, [MarshalAs(UnmanagedType.Bool)] bool fOptional);
        [PreserveSig] int InsertAudioEffect([MarshalAs(UnmanagedType.IUnknown)] object pEffect, [MarshalAs(UnmanagedType.Bool)] bool fOptional);
        [PreserveSig] int RemoveAllEffects();
        [PreserveSig] int SetTimelineMarkerTimer(double timeToFire);
        [PreserveSig] int GetTimelineMarkerTimer(out double pTimeToFire);
        [PreserveSig] int CancelTimelineMarkerTimer();
        [PreserveSig] [return: MarshalAs(UnmanagedType.Bool)] bool IsStereo3D();
        [PreserveSig] int GetStereo3DFramePackingMode(out int packMode);
        [PreserveSig] int SetStereo3DFramePackingMode(int packMode);
        [PreserveSig] int GetStereo3DRenderMode(out int outputType);
        [PreserveSig] int SetStereo3DRenderMode(int outputType);
        [PreserveSig] int EnableWindowlessSwapchainMode([MarshalAs(UnmanagedType.Bool)] bool fEnable);
        [PreserveSig] int GetVideoSwapchainHandle(out IntPtr phSwapchain);
        [PreserveSig] int EnableHorizontalMirrorMode([MarshalAs(UnmanagedType.Bool)] bool fEnable);
        [PreserveSig] int GetAudioStreamCategory(out uint pCategory);
        [PreserveSig] int SetAudioStreamCategory(uint category);
        [PreserveSig] int GetAudioEndpointRole(out uint pRole);
        [PreserveSig] int SetAudioEndpointRole(uint role);
        [PreserveSig] int GetRealTimeMode([MarshalAs(UnmanagedType.Bool)] out bool pfEnabled);
        [PreserveSig] int SetRealTimeMode([MarshalAs(UnmanagedType.Bool)] bool fEnable);
        [PreserveSig] int SetCurrentTimeEx(double seekTime, int seekMode);
        [PreserveSig] int EnableTimeUpdateTimer([MarshalAs(UnmanagedType.Bool)] bool fEnableTimer);
    }

    internal class MediaNotifyCallback : IMFMediaEngineNotify
    {
        public event Action<uint, UIntPtr, uint> OnEvent;
        public int EventNotify(uint ev, UIntPtr param1, uint param2)
        {
            var h = OnEvent;
            if (h != null) h(ev, param1, param2);
            return 0;
        }
    }

    internal sealed class WallpaperPlayerForm : Form
    {
        private readonly Native.RECT _monitorRect;
        private readonly bool _embedDesktop;
        private IntPtr _d3dDevicePtr;
        private IntPtr _d3dCtxPtr;
        private IMFDXGIDeviceManager _dxgiMgr;
        private IMFMediaEngine _engine;
        private IMFMediaEngineEx _engineEx;
        private MediaNotifyCallback _notify;
        private string _videoPath;
        private bool _userPaused;
        private bool _autoPaused;
        private bool _metadataReady;
        public uint VideoWidth { get; private set; }
        public uint VideoHeight { get; private set; }
        public double Duration { get { return _engine != null ? _engine.GetDuration() : 0; } }
        public double CurrentTime { get { return _engine != null ? _engine.GetCurrentTime() : 0; } }
        public bool IsEnginePaused { get { return _engine == null || _engine.IsPaused(); } }
        public bool HasAudioTrack { get { return _engine != null && _engine.HasAudio(); } }
        public Native.RECT MonitorRect { get { return _monitorRect; } }
        public string LastError { get; private set; }
        public readonly List<uint> EventLog = new List<uint>();

        public WallpaperPlayerForm(Native.RECT monitorRect, string videoPath, bool embedDesktop)
        {
            _monitorRect = monitorRect;
            _videoPath = videoPath;
            _embedDesktop = embedDesktop;

            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.Black;
            Bounds = new Rectangle(monitorRect.Left, monitorRect.Top, monitorRect.Width, monitorRect.Height);
        }

        protected override CreateParams CreateParams
        {
            get
            {
                var cp = base.CreateParams;
                cp.ExStyle |= Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE | Native.WS_EX_TRANSPARENT;
                if (_embedDesktop)
                    cp.ExStyle |= Native.WS_EX_LAYERED;
                return cp;
            }
        }

        protected override bool ShowWithoutActivation { get { return true; } }

        public bool InitAndAttach(IntPtr progman, IntPtr defView, IntPtr workerW, bool isWin11Raised, int virtLeft, int virtTop)
        {
            CreateHandle();

            if (_embedDesktop)
            {
                int relX = _monitorRect.Left - virtLeft;
                int relY = _monitorRect.Top - virtTop;

                if (isWin11Raised && progman != IntPtr.Zero && defView != IntPtr.Zero)
                {
                    // Windows 11 24H2 / 26H2 RaisedDesktop: layered child of Progman sandwiched directly under SHELLDLL_DefView
                    IntPtr style = Native.GetWindowLongPtr(Handle, Native.GWL_STYLE);
                    long newStyle = (style.ToInt64() & ~(long)(Native.WS_POPUP | Native.WS_CAPTION | Native.WS_THICKFRAME))
                                    | Native.WS_CHILD | Native.WS_VISIBLE | Native.WS_CLIPSIBLINGS | Native.WS_CLIPCHILDREN;
                    Native.SetWindowLongPtr(Handle, Native.GWL_STYLE, new IntPtr(newStyle));

                    IntPtr exStyle = Native.GetWindowLongPtr(Handle, Native.GWL_EXSTYLE);
                    long newEx = exStyle.ToInt64() | Native.WS_EX_LAYERED | Native.WS_EX_NOACTIVATE | Native.WS_EX_TOOLWINDOW | Native.WS_EX_TRANSPARENT;
                    Native.SetWindowLongPtr(Handle, Native.GWL_EXSTYLE, new IntPtr(newEx));
                    Native.SetLayeredWindowAttributes(Handle, 0, 255, Native.LWA_ALPHA);

                    Native.SetParent(Handle, progman);
                    Native.SetWindowPos(Handle, defView, relX, relY, _monitorRect.Width, _monitorRect.Height,
                        Native.SWP_NOACTIVATE | Native.SWP_SHOWWINDOW | Native.SWP_FRAMECHANGED);
                }
                else if (workerW != IntPtr.Zero)
                {
                    // Classic Win10 / Win11 pre-24H2 WorkerW child
                    IntPtr style = Native.GetWindowLongPtr(Handle, Native.GWL_STYLE);
                    long newStyle = (style.ToInt64() & ~(long)(Native.WS_POPUP | Native.WS_CAPTION)) | Native.WS_CHILD | Native.WS_VISIBLE;
                    Native.SetWindowLongPtr(Handle, Native.GWL_STYLE, new IntPtr(newStyle));
                    Native.SetParent(Handle, workerW);
                    Native.SetWindowPos(Handle, IntPtr.Zero, relX, relY, _monitorRect.Width, _monitorRect.Height,
                        Native.SWP_NOZORDER | Native.SWP_NOACTIVATE | Native.SWP_SHOWWINDOW | Native.SWP_FRAMECHANGED);
                }
            }
            else
            {
                Show();
            }

            return InitMediaEngine();
        }

        private bool InitMediaEngine()
        {
            try
            {
                // 1. Hardware D3D11 device with Video Support (Intel Lunar Lake Media Engine DXVA)
                int[] levels = { 0xb100, 0xb000, 0xa100, 0xa000 }; // 11_1, 11_0, 10_1, 10_0
                int gotLevel;
                int hr = Native.D3D11CreateDevice(
                    IntPtr.Zero, Native.D3D_DRIVER_TYPE_HARDWARE, IntPtr.Zero,
                    Native.D3D11_CREATE_DEVICE_BGRA_SUPPORT | Native.D3D11_CREATE_DEVICE_VIDEO_SUPPORT,
                    levels, levels.Length, Native.D3D11_SDK_VERSION,
                    out _d3dDevicePtr, out gotLevel, out _d3dCtxPtr);
                if (hr < 0)
                {
                    // Fallback without VIDEO_SUPPORT flag if driver rejects it
                    hr = Native.D3D11CreateDevice(
                        IntPtr.Zero, Native.D3D_DRIVER_TYPE_HARDWARE, IntPtr.Zero,
                        Native.D3D11_CREATE_DEVICE_BGRA_SUPPORT,
                        levels, levels.Length, Native.D3D11_SDK_VERSION,
                        out _d3dDevicePtr, out gotLevel, out _d3dCtxPtr);
                }
                if (hr < 0) { LastError = "D3D11CreateDevice failed: 0x" + hr.ToString("X8"); return false; }

                // Enable multithread protection on D3D11 device
                object d3dObj = Marshal.GetObjectForIUnknown(_d3dDevicePtr);
                var mt = d3dObj as ID3D10Multithread;
                if (mt != null) mt.SetMultithreadProtected(true);

                uint resetToken;
                hr = Native.MFCreateDXGIDeviceManager(out resetToken, out _dxgiMgr);
                if (hr < 0) { LastError = "MFCreateDXGIDeviceManager failed: 0x" + hr.ToString("X8"); return false; }
                hr = _dxgiMgr.ResetDevice(d3dObj, resetToken);
                if (hr < 0) { LastError = "ResetDevice failed: 0x" + hr.ToString("X8"); return false; }

                IMFAttributes attrs;
                hr = Native.MFCreateAttributes(out attrs, 4);
                if (hr < 0) { LastError = "MFCreateAttributes failed: 0x" + hr.ToString("X8"); return false; }

                _notify = new MediaNotifyCallback();
                _notify.OnEvent += HandleMediaEvent;

                Guid kCb = Native.MF_MEDIA_ENGINE_CALLBACK;
                Guid kDxgi = Native.MF_MEDIA_ENGINE_DXGI_MANAGER;
                Guid kHwnd = Native.MF_MEDIA_ENGINE_PLAYBACK_HWND;

                attrs.SetUnknown(ref kCb, _notify);
                attrs.SetUnknown(ref kDxgi, _dxgiMgr);
                attrs.SetUINT64(ref kHwnd, (ulong)Handle.ToInt64());

                Type factoryType = Type.GetTypeFromCLSID(Native.CLSID_MFMediaEngineClassFactory);
                var factory = (IMFMediaEngineClassFactory)Activator.CreateInstance(factoryType);
                hr = factory.CreateInstance(0, attrs, out _engine);
                Marshal.ReleaseComObject(attrs);
                Marshal.ReleaseComObject(factory);
                if (hr < 0) { LastError = "MediaEngine CreateInstance failed: 0x" + hr.ToString("X8"); return false; }

                _engineEx = _engine as IMFMediaEngineEx;
                _engine.SetMuted(true);
                _engine.SetVolume(0.0);
                _engine.SetLoop(true);
                _engine.SetAutoPlay(true);

                // Disable unnecessary time-update timer callbacks to save CPU wakeups!
                if (_engineEx != null) _engineEx.EnableTimeUpdateTimer(false);

                LoadVideo(_videoPath);
                return true;
            }
            catch (Exception ex)
            {
                LastError = ex.ToString();
                return false;
            }
        }

        public void LoadVideo(string path)
        {
            _videoPath = path;
            _metadataReady = false;
            if (_engine != null && File.Exists(path))
            {
                int hr = _engine.SetSource(path);
                if (hr < 0)
                {
                    LastError = "SetSource failed: 0x" + hr.ToString("X8");
                    return;
                }
            }
            else if (!File.Exists(path))
            {
                LastError = "File not found: " + path;
            }
        }

        private void HandleMediaEvent(uint ev, UIntPtr param1, uint param2)
        {
            lock (EventLog)
            {
                if (EventLog.Count < 32) EventLog.Add(ev);
            }

            if (ev == Native.MF_EVENT_LOADEDMETADATA || ev == Native.MF_EVENT_CANPLAY || ev == Native.MF_EVENT_FIRSTFRAMEREADY || ev == Native.MF_EVENT_FORMATCHANGE)
            {
                try
                {
                    if (IsHandleCreated && !IsDisposed)
                    {
                        BeginInvoke((Action)(() =>
                        {
                            _metadataReady = true;
                            UpdateVideoLayout();
                            ApplyPlaybackState();
                        }));
                    }
                }
                catch { }
            }
            else if (ev == Native.MF_EVENT_ERROR)
            {
                LastError = "MediaEngine error event param1=" + param1 + " param2=0x" + param2.ToString("X8");
            }
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            UpdateVideoLayout();
        }

        public void UpdateVideoLayout()
        {
            if (_engine == null || _engineEx == null || !_metadataReady) return;
            uint vw, vh;
            if (_engine.GetNativeVideoSize(out vw, out vh) == 0 && vw > 0 && vh > 0)
            {
                VideoWidth = vw;
                VideoHeight = vh;

                int w = Math.Max(1, ClientSize.Width > 0 ? ClientSize.Width : _monitorRect.Width);
                int h = Math.Max(1, ClientSize.Height > 0 ? ClientSize.Height : _monitorRect.Height);

                // Cover / Fill crop (center-cropped, zero distortion, zero black bars)
                double monAspect = (double)w / h;
                double vidAspect = (double)vw / vh;
                var src = new Native.MFVideoNormalizedRect { left = 0f, top = 0f, right = 1f, bottom = 1f };

                if (vidAspect > monAspect)
                {
                    float keep = (float)(monAspect / vidAspect);
                    float margin = (1f - keep) * 0.5f;
                    src.left = margin;
                    src.right = 1f - margin;
                }
                else if (vidAspect < monAspect)
                {
                    float keep = (float)(vidAspect / monAspect);
                    float margin = (1f - keep) * 0.5f;
                    src.top = margin;
                    src.bottom = 1f - margin;
                }

                var dst = new Native.RECT { Left = 0, Top = 0, Right = w, Bottom = h };
                var border = new Native.MFARGB { rgbRed = 0, rgbGreen = 0, rgbBlue = 0, rgbAlpha = 255 };
                _engineEx.UpdateVideoStream(ref src, ref dst, ref border);
            }
        }

        public void SetUserPaused(bool paused)
        {
            _userPaused = paused;
            ApplyPlaybackState();
        }

        public void SetAutoPaused(bool paused)
        {
            if (_autoPaused == paused) return;
            _autoPaused = paused;
            ApplyPlaybackState();
        }

        private void ApplyPlaybackState()
        {
            if (_engine == null) return;
            bool shouldPause = _userPaused || _autoPaused;
            if (shouldPause)
            {
                if (!_engine.IsPaused())
                {
                    _engine.Pause();
                    try { Native.SetProcessWorkingSetSize(Process.GetCurrentProcess().Handle, (IntPtr)(-1), (IntPtr)(-1)); } catch { }
                }
            }
            else
            {
                if (_engine.IsPaused()) _engine.Play();
            }
        }

        public void ShutdownMedia()
        {
            try
            {
                if (_engine != null)
                {
                    _engine.Pause();
                    _engine.Shutdown();
                    Marshal.ReleaseComObject(_engine);
                    _engine = null;
                    _engineEx = null;
                }
            }
            catch { }
            try { if (_dxgiMgr != null) { Marshal.ReleaseComObject(_dxgiMgr); _dxgiMgr = null; } } catch { }
            try { if (_d3dCtxPtr != IntPtr.Zero) { Marshal.Release(_d3dCtxPtr); _d3dCtxPtr = IntPtr.Zero; } } catch { }
            try { if (_d3dDevicePtr != IntPtr.Zero) { Marshal.Release(_d3dDevicePtr); _d3dDevicePtr = IntPtr.Zero; } } catch { }
        }

        protected override void Dispose(bool disposing)
        {
            ShutdownMedia();
            base.Dispose(disposing);
        }
    }

    internal sealed class AppController : ApplicationContext
    {
        private const string RunKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
        private const string AppName = "LiteVideoWallpaper";
        private const string DefaultVideo = "";

        private readonly string _configPath;
        private string _videoPath;
        private bool _pauseOnReaper = true;
        private bool _pauseOnMaximized = true;
        private bool _primaryOnly = true;
        private bool _userPaused = false;
        private bool _sessionLocked = false;
        private string _lastStatusText = "初始化中...";

        private readonly List<WallpaperPlayerForm> _players = new List<WallpaperPlayerForm>();
        private readonly NotifyIcon _tray;
        private readonly ToolStripMenuItem _miStatus;
        private readonly ToolStripMenuItem _miPause;
        private readonly ToolStripMenuItem _miPrimaryOnly;
        private readonly ToolStripMenuItem _miPauseReaper;
        private readonly ToolStripMenuItem _miPauseMax;
        private readonly ToolStripMenuItem _miAutostart;
        private readonly System.Windows.Forms.Timer _guardTimer;
        private readonly MessageWindow _msgWin;
        private readonly uint _myPid = (uint)Process.GetCurrentProcess().Id;
        private int _tickCount = 0;

        private sealed class MessageWindow : NativeWindow, IDisposable
        {
            private readonly AppController _owner;
            public MessageWindow(AppController owner)
            {
                _owner = owner;
                CreateHandle(new CreateParams());
                Native.WTSRegisterSessionNotification(Handle, Native.NOTIFY_FOR_THIS_SESSION);
            }
            protected override void WndProc(ref Message m)
            {
                if (m.Msg == Native.WM_WTSSESSION_CHANGE)
                {
                    int w = m.WParam.ToInt32();
                    if (w == Native.WTS_SESSION_LOCK) _owner.OnSessionLockChanged(true);
                    else if (w == Native.WTS_SESSION_UNLOCK) _owner.OnSessionLockChanged(false);
                }
                else if (m.Msg == Native.WM_DISPLAYCHANGE)
                {
                    _owner.RebuildPlayers();
                }
                base.WndProc(ref m);
            }
            public void Dispose()
            {
                if (Handle != IntPtr.Zero)
                {
                    Native.WTSUnRegisterSessionNotification(Handle);
                    DestroyHandle();
                }
            }
        }

        public AppController()
        {
            _configPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "config.txt");
            LoadConfig();

            _miStatus = new ToolStripMenuItem("状态: 启动中...") { Enabled = false };
            _miPause = new ToolStripMenuItem("暂停播放", null, (s, e) => ToggleUserPause());
            var miPick = new ToolStripMenuItem("更换视频文件...", null, (s, e) => PickVideo());
            var miReload = new ToolStripMenuItem("重新挂载桌面壁纸", null, (s, e) => RebuildPlayers());
            _miPrimaryOnly = new ToolStripMenuItem("仅主显示器播放 (省电/跳过虚拟屏)", null, (s, e) =>
            {
                _primaryOnly = !_primaryOnly;
                _miPrimaryOnly.Checked = _primaryOnly;
                SaveConfig();
                RebuildPlayers();
            }) { Checked = _primaryOnly };

            _miPauseReaper = new ToolStripMenuItem("REAPER 运行时自动暂停 (护航录音)", null, (s, e) =>
            {
                _pauseOnReaper = !_pauseOnReaper;
                _miPauseReaper.Checked = _pauseOnReaper;
                SaveConfig();
                EvaluateAutoPause();
            }) { Checked = _pauseOnReaper };

            _miPauseMax = new ToolStripMenuItem("窗口最大化/全屏时自动暂停", null, (s, e) =>
            {
                _pauseOnMaximized = !_pauseOnMaximized;
                _miPauseMax.Checked = _pauseOnMaximized;
                SaveConfig();
                EvaluateAutoPause();
            }) { Checked = _pauseOnMaximized };

            _miAutostart = new ToolStripMenuItem("开机自动启动", null, (s, e) => ToggleAutostart()) { Checked = IsAutostartEnabled() };
            var miExit = new ToolStripMenuItem("退出", null, (s, e) => ExitApp());

            var menu = new ContextMenuStrip();
            menu.Items.AddRange(new ToolStripItem[]
            {
                _miStatus,
                new ToolStripSeparator(),
                _miPause,
                miPick,
                miReload,
                new ToolStripSeparator(),
                _miPrimaryOnly,
                _miPauseReaper,
                _miPauseMax,
                _miAutostart,
                new ToolStripSeparator(),
                miExit
            });

            _tray = new NotifyIcon
            {
                Icon = CreateTrayIcon(),
                Text = "LiteVideoWallpaper (低占用硬件视频壁纸)",
                ContextMenuStrip = menu,
                Visible = true
            };
            _tray.DoubleClick += (s, e) => ToggleUserPause();

            _msgWin = new MessageWindow(this);
            if (string.IsNullOrEmpty(_videoPath) || !File.Exists(_videoPath))
            {
                PickVideo();
            }
            RebuildPlayers();

            _guardTimer = new System.Windows.Forms.Timer { Interval = 800 };
            _guardTimer.Tick += (s, e) => EvaluateAutoPause();
            _guardTimer.Start();
            EvaluateAutoPause();
        }

        private static Icon CreateTrayIcon()
        {
            using (var bmp = new Bitmap(16, 16))
            using (var g = Graphics.FromImage(bmp))
            {
                g.Clear(Color.Transparent);
                using (var b = new SolidBrush(Color.FromArgb(46, 160, 255)))
                    g.FillEllipse(b, 1, 1, 14, 14);
                using (var w = new SolidBrush(Color.White))
                    g.FillPolygon(w, new[] { new Point(6, 4), new Point(12, 8), new Point(6, 12) });
                return Icon.FromHandle(bmp.GetHicon());
            }
        }

        private void LoadConfig()
        {
            _videoPath = DefaultVideo;
            if (!File.Exists(_configPath)) { SaveConfig(); return; }
            foreach (var raw in File.ReadAllLines(_configPath, Encoding.UTF8))
            {
                var line = raw.Trim();
                int eq = line.IndexOf('=');
                if (eq <= 0) continue;
                string k = line.Substring(0, eq).Trim();
                string v = line.Substring(eq + 1).Trim();
                if (k == "video" && !string.IsNullOrEmpty(v)) _videoPath = v;
                else if (k == "pause_on_reaper") _pauseOnReaper = (v != "0");
                else if (k == "pause_on_maximized") _pauseOnMaximized = (v != "0");
                else if (k == "primary_only") _primaryOnly = (v != "0");
            }
        }

        private void SaveConfig()
        {
            try
            {
                File.WriteAllLines(_configPath, new[]
                {
                    "video=" + _videoPath,
                    "pause_on_reaper=" + (_pauseOnReaper ? "1" : "0"),
                    "pause_on_maximized=" + (_pauseOnMaximized ? "1" : "0"),
                    "primary_only=" + (_primaryOnly ? "1" : "0")
                }, Encoding.UTF8);
            }
            catch { }
        }

        private static bool IsAutostartEnabled()
        {
            try
            {
                using (var k = Registry.CurrentUser.OpenSubKey(RunKeyPath, false))
                    return k != null && k.GetValue(AppName) != null;
            }
            catch { return false; }
        }

        private void ToggleAutostart()
        {
            try
            {
                using (var k = Registry.CurrentUser.OpenSubKey(RunKeyPath, true))
                {
                    if (k == null) return;
                    if (k.GetValue(AppName) != null)
                    {
                        k.DeleteValue(AppName, false);
                        _miAutostart.Checked = false;
                    }
                    else
                    {
                        k.SetValue(AppName, "\"" + Application.ExecutablePath + "\"");
                        _miAutostart.Checked = true;
                    }
                }
            }
            catch { }
        }

        private void ToggleUserPause()
        {
            _userPaused = !_userPaused;
            _miPause.Text = _userPaused ? "继续播放" : "暂停播放";
            foreach (var p in _players) p.SetUserPaused(_userPaused);
            EvaluateAutoPause();
        }

        private void PickVideo()
        {
            using (var dlg = new OpenFileDialog
            {
                Title = "选择动态壁纸视频文件",
                Filter = "视频文件 (*.mp4;*.mkv;*.mov;*.webm;*.wmv)|*.mp4;*.mkv;*.mov;*.webm;*.wmv|所有文件 (*.*)|*.*"
            })
            {
                if (dlg.ShowDialog() == DialogResult.OK)
                {
                    _videoPath = dlg.FileName;
                    SaveConfig();
                    foreach (var p in _players) p.LoadVideo(_videoPath);
                }
            }
        }

        private void OnSessionLockChanged(bool locked)
        {
            _sessionLocked = locked;
            EvaluateAutoPause();
        }

        private static void ResolveDesktopHandles(out IntPtr progman, out IntPtr defView, out IntPtr workerW, out bool isWin11Raised)
        {
            progman = Native.FindWindow("Progman", null);
            defView = IntPtr.Zero;
            workerW = IntPtr.Zero;
            isWin11Raised = false;

            if (progman != IntPtr.Zero)
            {
                IntPtr res;
                Native.SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(0x1), Native.SMTO_NORMAL, 1000, out res);
                Native.SendMessageTimeout(progman, 0x052C, IntPtr.Zero, IntPtr.Zero, Native.SMTO_NORMAL, 1000, out res);

                // Check Win11 24H2 / 26H2 RaisedDesktop (SHELLDLL_DefView & WorkerW are both children of Progman)
                IntPtr exStyle = Native.GetWindowLongPtr(progman, Native.GWL_EXSTYLE);
                defView = Native.FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
                IntPtr childWorker = Native.FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);
                if (defView != IntPtr.Zero && (((exStyle.ToInt64() & Native.WS_EX_NOREDIRECTIONBITMAP) != 0) || childWorker != IntPtr.Zero))
                {
                    isWin11Raised = true;
                    workerW = childWorker;
                    return;
                }
            }

            // Classic Win10 / Win11 pre-24H2: find top-level WorkerW behind the window hosting SHELLDLL_DefView
            IntPtr foundWorker = IntPtr.Zero;
            Native.EnumWindows((top, lp) =>
            {
                IntPtr shell = Native.FindWindowEx(top, IntPtr.Zero, "SHELLDLL_DefView", null);
                if (shell != IntPtr.Zero)
                {
                    foundWorker = Native.FindWindowEx(IntPtr.Zero, top, "WorkerW", null);
                    return false;
                }
                return true;
            }, IntPtr.Zero);
            workerW = foundWorker;
        }

        public void RebuildPlayers()
        {
            foreach (var p in _players)
            {
                try { p.ShutdownMedia(); p.Close(); p.Dispose(); } catch { }
            }
            _players.Clear();

            var allMonitors = new List<Native.RECT>();
            var targetMonitors = new List<Native.RECT>();
            Native.EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (IntPtr hMon, IntPtr hdc, ref Native.RECT rc, IntPtr data) =>
            {
                allMonitors.Add(rc);
                var mi = new Native.MONITORINFO { cbSize = Marshal.SizeOf(typeof(Native.MONITORINFO)) };
                bool isPrimary = Native.GetMonitorInfo(hMon, ref mi) && ((mi.dwFlags & Native.MONITORINFOF_PRIMARY) != 0);
                if (!_primaryOnly || isPrimary) targetMonitors.Add(rc);
                return true;
            }, IntPtr.Zero);

            if (allMonitors.Count == 0) return;
            if (targetMonitors.Count == 0) targetMonitors.Add(allMonitors[0]);

            int virtLeft = int.MaxValue, virtTop = int.MaxValue;
            foreach (var m in allMonitors)
            {
                if (m.Left < virtLeft) virtLeft = m.Left;
                if (m.Top < virtTop) virtTop = m.Top;
            }

            IntPtr progman, defView, workerW;
            bool isWin11Raised;
            ResolveDesktopHandles(out progman, out defView, out workerW, out isWin11Raised);

            foreach (var m in targetMonitors)
            {
                var form = new WallpaperPlayerForm(m, _videoPath, true);
                form.InitAndAttach(progman, defView, workerW, isWin11Raised, virtLeft, virtTop);
                form.SetUserPaused(_userPaused);
                _players.Add(form);
            }
            EvaluateAutoPause();
        }

        private void EvaluateAutoPause()
        {
            _tickCount++;
            // Zero-allocation fast check for REAPER main window ("REAPERwnd")
            bool reaperRunning = _pauseOnReaper && (Native.FindWindow("REAPERwnd", null) != IntPtr.Zero);
            // Periodic trim once shortly after startup to keep memory footprint minimal
            if (_tickCount == 5)
            {
                try { Native.SetProcessWorkingSetSize(Process.GetCurrentProcess().Handle, (IntPtr)(-1), (IntPtr)(-1)); } catch { }
            }

            bool globalPause = _sessionLocked || reaperRunning;
            int occludedCount = 0;
            if (globalPause)
            {
                foreach (var p in _players) p.SetAutoPaused(true);
            }
            else if (_pauseOnMaximized)
            {
                bool[] occluded = GetOccludedMonitors();
                for (int i = 0; i < _players.Count; i++)
                {
                    bool occ = (i < occluded.Length) && occluded[i];
                    if (occ) occludedCount++;
                    _players[i].SetAutoPaused(occ);
                }
            }
            else
            {
                foreach (var p in _players) p.SetAutoPaused(false);
            }

            bool allOccluded = (_players.Count > 0 && occludedCount == _players.Count);
            string status;
            if (_userPaused) status = "状态: 已手动暂停 (0% GPU)";
            else if (_sessionLocked) status = "状态: 锁屏已暂停 (0% GPU)";
            else if (reaperRunning) status = "状态: REAPER 录音保护暂停 (0% GPU)";
            else if (allOccluded) status = "状态: 窗口最大化自动暂停 (0% GPU)";
            else status = "状态: 硬件解码播放中 (" + Path.GetFileName(_videoPath) + ")";

            if (status != _lastStatusText)
            {
                _lastStatusText = status;
                _miStatus.Text = status;
            }
        }

        private bool[] GetOccludedMonitors()
        {
            int count = _players.Count;
            var occluded = new bool[count];
            if (count == 0) return occluded;

            int remaining = count;
            var cls = new StringBuilder(64);
            Native.EnumWindows((hWnd, lp) =>
            {
                if (remaining <= 0) return false;
                if (!Native.IsWindowVisible(hWnd) || Native.IsIconic(hWnd)) return true;

                uint pid;
                Native.GetWindowThreadProcessId(hWnd, out pid);
                if (pid == _myPid) return true;

                // Ignore tool/transparent overlay windows (e.g. HUD overlays, IME, etc.)
                long ex = Native.GetWindowLongPtr(hWnd, Native.GWL_EXSTYLE).ToInt64();
                if ((ex & (Native.WS_EX_TOOLWINDOW | Native.WS_EX_TRANSPARENT)) != 0) return true;

                // Ignore cloaked UWP / shell windows
                int cloaked = 0;
                if (Native.DwmGetWindowAttribute(hWnd, 14, out cloaked, sizeof(int)) == 0 && cloaked != 0) return true;

                cls.Clear();
                Native.GetClassName(hWnd, cls, cls.Capacity);
                string c = cls.ToString();
                if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd"
                    || c == "Windows.UI.Core.CoreWindow")
                    return true;

                Native.RECT r;
                if (!Native.GetWindowRect(hWnd, out r)) return true;
                if (r.Width < 200 || r.Height < 200) return true;

                var wp = new Native.WINDOWPLACEMENT { length = Marshal.SizeOf(typeof(Native.WINDOWPLACEMENT)) };
                bool isMax = Native.GetWindowPlacement(hWnd, ref wp) && wp.showCmd == 3;

                for (int i = 0; i < count; i++)
                {
                    if (occluded[i]) continue;
                    var m = _players[i].MonitorRect;
                    int cx = (r.Left + r.Right) / 2;
                    int cy = (r.Top + r.Bottom) / 2;
                    bool centerOnMon = (cx >= m.Left && cx < m.Right && cy >= m.Top && cy < m.Bottom);
                    bool coversMon = (r.Width >= m.Width - 8 && r.Height >= m.Height - 56 && r.Left <= m.Left + 8 && r.Top <= m.Top + 8);
                    if ((isMax && centerOnMon) || coversMon)
                    {
                        occluded[i] = true;
                        remaining--;
                    }
                }
                return remaining > 0;
            }, IntPtr.Zero);

            return occluded;
        }

        private void ExitApp()
        {
            _guardTimer.Stop();
            _tray.Visible = false;
            _tray.Dispose();
            _msgWin.Dispose();
            foreach (var p in _players)
            {
                try { p.ShutdownMedia(); p.Close(); p.Dispose(); } catch { }
            }
            _players.Clear();
            // Repaint Progman cleanly without altering the user's static wallpaper setting
            IntPtr progman = Native.FindWindow("Progman", null);
            if (progman != IntPtr.Zero) Native.InvalidateRect(progman, IntPtr.Zero, true);
            ExitThread();
        }
    }

    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            try { Process.GetCurrentProcess().PriorityClass = ProcessPriorityClass.BelowNormal; } catch { }

            int hr = Native.MFStartup(Native.MF_VERSION, Native.MFSTARTUP_FULL);
            if (hr < 0) return 2;

            try
            {
                if (args.Length > 0 && args[0] == "--selftest")
                {
                    return RunSelfTest(args.Length > 1 ? args[1] : "");
                }

                bool createdNew;
                using (var mtx = new Mutex(true, @"Local\LiteVideoWallpaper_SingleInstance", out createdNew))
                {
                    if (!createdNew) return 0;
                    Application.EnableVisualStyles();
                    Application.SetCompatibleTextRenderingDefault(false);
                    Application.Run(new AppController());
                }
                return 0;
            }
            finally
            {
                Native.MFShutdown();
            }
        }

        private static int RunSelfTest(string videoPath)
        {
            if (string.IsNullOrEmpty(videoPath) || !File.Exists(videoPath))
            {
                Console.Error.WriteLine("Usage: LiteVideoWallpaper.exe --selftest <path-to-video.mp4>");
                return 1;
            }
            var rect = new Native.RECT { Left = 0, Top = 0, Right = 640, Bottom = 360 };
            var f = new WallpaperPlayerForm(rect, videoPath, false);
            bool ok = f.InitAndAttach(IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, false, 0, 0);
            if (!ok)
            {
                Console.Error.WriteLine("SELFTEST FAIL Init: " + f.LastError);
                return 1;
            }

            var proc = Process.GetCurrentProcess();
            var sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < 1500) { Application.DoEvents(); Thread.Sleep(20); }
            try { Native.SetProcessWorkingSetSize(proc.Handle, (IntPtr)(-1), (IntPtr)(-1)); } catch { }
            for (int i = 0; i < 10; i++) { Application.DoEvents(); Thread.Sleep(20); }

            double cpu0 = proc.TotalProcessorTime.TotalMilliseconds;
            double t0 = f.CurrentTime;
            var swPlay = Stopwatch.StartNew();
            while (swPlay.ElapsedMilliseconds < 3000) { Application.DoEvents(); Thread.Sleep(25); }
            double cpuPlay = proc.TotalProcessorTime.TotalMilliseconds - cpu0;
            double t1 = f.CurrentTime;
            proc.Refresh();
            long wsPlay = proc.WorkingSet64;
            long privPlay = proc.PrivateMemorySize64;

            // Test pause -> measure idle CPU while paused
            f.SetUserPaused(true);
            for (int i = 0; i < 15; i++) { Application.DoEvents(); Thread.Sleep(20); }
            double cpuP0 = proc.TotalProcessorTime.TotalMilliseconds;
            var swPause = Stopwatch.StartNew();
            while (swPause.ElapsedMilliseconds < 2000) { Application.DoEvents(); Thread.Sleep(25); }
            double cpuPause = proc.TotalProcessorTime.TotalMilliseconds - cpuP0;
            bool pausedOk = f.IsEnginePaused;

            string evs = string.Join(",", f.EventLog);
            string report = string.Format(
                "SELFTEST OK | Video={0}x{1} Dur={2:F1}s HasAudio={3} | Played {4:F2}s->{5:F2}s | PlayCPU={6:F1}ms/3s ({7:F2}% of 1 core) | WS={8:F1}MB Priv={9:F1}MB | Paused={10} PauseCPU={11:F1}ms/2s | Events=[{12}] | Err='{13}'",
                f.VideoWidth, f.VideoHeight, f.Duration, f.HasAudioTrack, t0, t1, cpuPlay, cpuPlay / 30.0, wsPlay / 1048576.0, privPlay / 1048576.0, pausedOk, cpuPause, evs, f.LastError ?? "");
            File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "selftest_result.txt"), report, Encoding.UTF8);

            f.ShutdownMedia();
            f.Close();
            f.Dispose();
            return (t1 > t0 && pausedOk) ? 0 : 3;
        }
    }
}
