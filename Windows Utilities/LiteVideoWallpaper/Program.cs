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
    internal enum WallpaperMode
    {
        Sync = 0,
        Independent = 1
    }

    internal sealed class MonitorInfoItem
    {
        public string DeviceName;
        public string FriendlyName;
        public string DisplayLabel;
        public int DisplayNumber;
        public string PositionTag;
        public bool IsPrimary;
        public Native.RECT Bounds;
        public Native.RECT WorkArea;
    }

    internal sealed class MonitorConfigEntry
    {
        public string DeviceName;
        public bool Enabled;
        public string VideoPath;
    }

    internal sealed class MultiScreenConfigSnapshot
    {
        public WallpaperMode Mode;
        public bool PrimaryOnly;
        public string SyncVideoPath;
        public Dictionary<string, MonitorConfigEntry> Monitors;

        public MultiScreenConfigSnapshot()
        {
            Mode = WallpaperMode.Sync;
            PrimaryOnly = false;
            SyncVideoPath = "";
            Monitors = new Dictionary<string, MonitorConfigEntry>(StringComparer.OrdinalIgnoreCase);
        }

        public MultiScreenConfigSnapshot Clone()
        {
            var copy = new MultiScreenConfigSnapshot();
            copy.Mode = Mode;
            copy.PrimaryOnly = PrimaryOnly;
            copy.SyncVideoPath = SyncVideoPath ?? "";
            copy.Monitors = new Dictionary<string, MonitorConfigEntry>(StringComparer.OrdinalIgnoreCase);
            if (Monitors != null)
            {
                foreach (var kv in Monitors)
                {
                    var entry = kv.Value;
                    if (entry == null) continue;
                    string key = !string.IsNullOrEmpty(entry.DeviceName) ? entry.DeviceName : kv.Key;
                    if (string.IsNullOrEmpty(key)) continue;
                    copy.Monitors[key] = new MonitorConfigEntry
                    {
                        DeviceName = key,
                        Enabled = entry.Enabled,
                        VideoPath = entry.VideoPath ?? ""
                    };
                }
            }
            return copy;
        }
    }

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
        public const uint MF_EVENT_SEEKING = 16;
        public const uint MF_EVENT_SEEKED = 17;
        public const uint MF_EVENT_ENDED = 19;
        public const uint MF_EVENT_FORMATCHANGE = 1000;
        public const uint MF_EVENT_FIRSTFRAMEREADY = 1009;

        public static readonly Guid CLSID_MFMediaEngineClassFactory = new Guid("B44392DA-499B-446B-A4CB-005FEAD0E6D5");
        public static readonly Guid MF_MEDIA_ENGINE_CALLBACK = new Guid("C60381B8-83A4-41F8-A3D0-DE05076849A9");
        public static readonly Guid MF_MEDIA_ENGINE_DXGI_MANAGER = new Guid("065702DA-1094-486D-8617-EE7CC4EE4648");
        public static readonly Guid MF_MEDIA_ENGINE_VIDEO_OUTPUT_FORMAT = new Guid("5066893C-8CF9-42BC-8B8A-472212E52726");
        public static readonly Guid MF_MEDIA_ENGINE_PLAYBACK_HWND = new Guid("D988879B-67C9-4D92-BAA7-6EADD446039D");
        public static readonly Guid IID_ID3D10Multithread = new Guid("9B7E4E00-342C-4106-A19F-4F2704F689F0");
        public static readonly Guid IID_IDXGIDevice = new Guid("54EC77FA-1377-44E6-8C32-88FD5F44C84C");
        public static readonly Guid IID_IDCompositionDevice = new Guid("C37EA93A-E7AA-450D-B16F-9746CB0407F3");

        public const uint MONITORINFOF_PRIMARY = 0x00000001;
        public const uint QDC_ONLY_ACTIVE_PATHS = 0x00000002;
        public const uint DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME = 1;
        public const uint DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME = 2;

        [StructLayout(LayoutKind.Sequential)]
        public struct POINT { public int X, Y; }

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

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        public struct MONITORINFOEX
        {
            public int cbSize;
            public RECT rcMonitor;
            public RECT rcWork;
            public uint dwFlags;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
            public string szDevice;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        public struct DISPLAY_DEVICE
        {
            public int cb;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
            public string DeviceName;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
            public string DeviceString;
            public uint StateFlags;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
            public string DeviceID;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
            public string DeviceKey;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct LUID
        {
            public uint LowPart;
            public int HighPart;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct DISPLAYCONFIG_RATIONAL
        {
            public uint Numerator;
            public uint Denominator;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct DISPLAYCONFIG_PATH_SOURCE_INFO
        {
            public LUID adapterId;
            public uint id;
            public uint modeInfoIdx;
            public uint statusFlags;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct DISPLAYCONFIG_PATH_TARGET_INFO
        {
            public LUID adapterId;
            public uint id;
            public uint modeInfoIdx;
            public uint outputTechnology;
            public uint rotation;
            public uint scaling;
            public DISPLAYCONFIG_RATIONAL refreshRate;
            public uint scanLineOrdering;
            [MarshalAs(UnmanagedType.Bool)]
            public bool targetAvailable;
            public uint statusFlags;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct DISPLAYCONFIG_PATH_INFO
        {
            public DISPLAYCONFIG_PATH_SOURCE_INFO sourceInfo;
            public DISPLAYCONFIG_PATH_TARGET_INFO targetInfo;
            public uint flags;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct DISPLAYCONFIG_MODE_INFO
        {
            public uint infoType;
            public uint id;
            public LUID adapterId;
            public ulong pad0;
            public ulong pad1;
            public ulong pad2;
            public ulong pad3;
            public ulong pad4;
            public ulong pad5;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct DISPLAYCONFIG_DEVICE_INFO_HEADER
        {
            public uint type;
            public uint size;
            public LUID adapterId;
            public uint id;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        public struct DISPLAYCONFIG_SOURCE_DEVICE_NAME
        {
            public DISPLAYCONFIG_DEVICE_INFO_HEADER header;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
            public string viewGdiDeviceName;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        public struct DISPLAYCONFIG_TARGET_DEVICE_NAME
        {
            public DISPLAYCONFIG_DEVICE_INFO_HEADER header;
            public uint flags;
            public uint outputTechnology;
            public ushort edidManufactureId;
            public ushort edidProductCodeId;
            public uint connectorInstance;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)]
            public string monitorFriendlyDeviceName;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
            public string monitorDevicePath;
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

        [DllImport("user32.dll")]
        public static extern bool ScreenToClient(IntPtr hWnd, ref POINT lpPoint);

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

        [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "GetMonitorInfoW")]
        public static extern bool GetMonitorInfoEx(IntPtr hMonitor, ref MONITORINFOEX lpmi);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern bool EnumDisplayDevices(string lpDevice, uint iDevNum, ref DISPLAY_DEVICE lpDisplayDevice, uint dwFlags);

        [DllImport("user32.dll")]
        public static extern int GetDisplayConfigBufferSizes(uint flags, out uint numPathArrayElements, out uint numModeInfoArrayElements);

        [DllImport("user32.dll")]
        public static extern int QueryDisplayConfig(
            uint flags,
            ref uint numPathArrayElements,
            [Out] DISPLAYCONFIG_PATH_INFO[] pathArray,
            ref uint numModeInfoArrayElements,
            [Out] DISPLAYCONFIG_MODE_INFO[] modeInfoArray,
            IntPtr currentTopologyId);

        [DllImport("user32.dll")]
        public static extern int DisplayConfigGetDeviceInfo(ref DISPLAYCONFIG_SOURCE_DEVICE_NAME requestPacket);

        [DllImport("user32.dll")]
        public static extern int DisplayConfigGetDeviceInfo(ref DISPLAYCONFIG_TARGET_DEVICE_NAME requestPacket);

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

        [DllImport("dcomp.dll")]
        public static extern int DCompositionCreateDevice(IntPtr dxgiDevice, ref Guid iid, out IDCompositionDevice dcompositionDevice);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool CloseHandle(IntPtr hObject);

        [DllImport("ole32.dll", ExactSpelling = true)]
        public static extern int PropVariantClear(IntPtr pvar);

        [DllImport("kernel32.dll")]
        public static extern bool SetProcessWorkingSetSize(IntPtr hProcess, IntPtr dwMinimumWorkingSetSize, IntPtr dwMaximumWorkingSetSize);
    }

    internal static class MonitorEnumerator
    {
        public static List<MonitorInfoItem> GetMonitors()
        {
            var friendlyMap = QueryFriendlyMonitorNames();
            var list = new List<MonitorInfoItem>();

            Native.EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (IntPtr hMon, IntPtr hdc, ref Native.RECT rc, IntPtr data) =>
            {
                var mi = new Native.MONITORINFOEX();
                mi.cbSize = Marshal.SizeOf(typeof(Native.MONITORINFOEX));
                if (Native.GetMonitorInfoEx(hMon, ref mi))
                {
                    string dev = (mi.szDevice ?? "").Trim();
                    string friendly = ResolveFriendlyName(dev, friendlyMap);
                    list.Add(new MonitorInfoItem
                    {
                        DeviceName = dev,
                        FriendlyName = friendly,
                        IsPrimary = (mi.dwFlags & Native.MONITORINFOF_PRIMARY) != 0,
                        Bounds = mi.rcMonitor,
                        WorkArea = mi.rcWork
                    });
                }
                else
                {
                    var miBasic = new Native.MONITORINFO { cbSize = Marshal.SizeOf(typeof(Native.MONITORINFO)) };
                    bool primary = Native.GetMonitorInfo(hMon, ref miBasic) && ((miBasic.dwFlags & Native.MONITORINFOF_PRIMARY) != 0);
                    string fallbackDev = @"\\.\DISPLAY" + (list.Count + 1);
                    list.Add(new MonitorInfoItem
                    {
                        DeviceName = fallbackDev,
                        FriendlyName = "显示器 " + (list.Count + 1),
                        IsPrimary = primary,
                        Bounds = rc,
                        WorkArea = miBasic.rcWork.Width > 0 ? miBasic.rcWork : rc
                    });
                }
                return true;
            }, IntPtr.Zero);

            list.Sort((a, b) =>
            {
                int cmp = a.Bounds.Left.CompareTo(b.Bounds.Left);
                if (cmp != 0) return cmp;
                cmp = a.Bounds.Top.CompareTo(b.Bounds.Top);
                if (cmp != 0) return cmp;
                return StringComparer.OrdinalIgnoreCase.Compare(a.DeviceName, b.DeviceName);
            });

            AssignLabels(list);
            return list;
        }

        private static Dictionary<string, string> QueryFriendlyMonitorNames()
        {
            var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            try
            {
                uint pathCount, modeCount;
                int status = Native.GetDisplayConfigBufferSizes(Native.QDC_ONLY_ACTIVE_PATHS, out pathCount, out modeCount);
                if (status != 0 || pathCount == 0) return result;

                var paths = new Native.DISPLAYCONFIG_PATH_INFO[pathCount];
                var modes = new Native.DISPLAYCONFIG_MODE_INFO[modeCount];
                status = Native.QueryDisplayConfig(Native.QDC_ONLY_ACTIVE_PATHS, ref pathCount, paths, ref modeCount, modes, IntPtr.Zero);
                if (status != 0) return result;

                for (int i = 0; i < pathCount; i++)
                {
                    var srcName = new Native.DISPLAYCONFIG_SOURCE_DEVICE_NAME();
                    srcName.header.type = Native.DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME;
                    srcName.header.size = (uint)Marshal.SizeOf(typeof(Native.DISPLAYCONFIG_SOURCE_DEVICE_NAME));
                    srcName.header.adapterId = paths[i].sourceInfo.adapterId;
                    srcName.header.id = paths[i].sourceInfo.id;

                    if (Native.DisplayConfigGetDeviceInfo(ref srcName) != 0) continue;
                    string gdiName = (srcName.viewGdiDeviceName ?? "").Trim();
                    if (string.IsNullOrEmpty(gdiName)) continue;

                    var targetName = new Native.DISPLAYCONFIG_TARGET_DEVICE_NAME();
                    targetName.header.type = Native.DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME;
                    targetName.header.size = (uint)Marshal.SizeOf(typeof(Native.DISPLAYCONFIG_TARGET_DEVICE_NAME));
                    targetName.header.adapterId = paths[i].targetInfo.adapterId;
                    targetName.header.id = paths[i].targetInfo.id;

                    if (Native.DisplayConfigGetDeviceInfo(ref targetName) == 0)
                    {
                        string friendly = (targetName.monitorFriendlyDeviceName ?? "").Trim();
                        if (!string.IsNullOrEmpty(friendly) && !result.ContainsKey(gdiName))
                        {
                            result[gdiName] = friendly;
                        }
                    }
                }
            }
            catch { }
            return result;
        }

        private static string ResolveFriendlyName(string deviceName, Dictionary<string, string> qdcMap)
        {
            if (!string.IsNullOrEmpty(deviceName))
            {
                string qdcName;
                if (qdcMap != null && qdcMap.TryGetValue(deviceName, out qdcName) && !string.IsNullOrEmpty(qdcName))
                {
                    return qdcName;
                }

                try
                {
                    var dd = new Native.DISPLAY_DEVICE();
                    dd.cb = Marshal.SizeOf(typeof(Native.DISPLAY_DEVICE));
                    if (Native.EnumDisplayDevices(deviceName, 0, ref dd, 0))
                    {
                        string monStr = (dd.DeviceString ?? "").Trim();
                        if (!string.IsNullOrEmpty(monStr)) return monStr;
                    }

                    // Fallback: query adapter name
                    for (uint idx = 0; idx < 16; idx++)
                    {
                        var adapter = new Native.DISPLAY_DEVICE();
                        adapter.cb = Marshal.SizeOf(typeof(Native.DISPLAY_DEVICE));
                        if (!Native.EnumDisplayDevices(null, idx, ref adapter, 0)) break;
                        if (StringComparer.OrdinalIgnoreCase.Equals((adapter.DeviceName ?? "").Trim(), deviceName))
                        {
                            string adapterStr = (adapter.DeviceString ?? "").Trim();
                            if (!string.IsNullOrEmpty(adapterStr)) return adapterStr;
                            break;
                        }
                    }
                }
                catch { }
            }

            return !string.IsNullOrEmpty(deviceName) ? deviceName : "未知显示器";
        }

        private static void AssignLabels(List<MonitorInfoItem> list)
        {
            int count = list.Count;
            if (count == 0) return;

            bool isVertical = false;
            if (count >= 2)
            {
                int minL = int.MaxValue, maxL = int.MinValue, minT = int.MaxValue, maxT = int.MinValue;
                foreach (var m in list)
                {
                    if (m.Bounds.Left < minL) minL = m.Bounds.Left;
                    if (m.Bounds.Left > maxL) maxL = m.Bounds.Left;
                    if (m.Bounds.Top < minT) minT = m.Bounds.Top;
                    if (m.Bounds.Top > maxT) maxT = m.Bounds.Top;
                }
                if ((maxT - minT) > (maxL - minL)) isVertical = true;
            }

            for (int i = 0; i < count; i++)
            {
                var m = list[i];
                m.DisplayNumber = i + 1;

                string pos;
                if (count == 1)
                {
                    pos = m.IsPrimary ? "主屏" : "屏幕 1";
                }
                else if (count == 2)
                {
                    if (isVertical) pos = (i == 0) ? "上方" : "下方";
                    else pos = (i == 0) ? "左侧" : "右侧";
                }
                else if (count == 3)
                {
                    if (isVertical) pos = (i == 0) ? "上方" : ((i == 1) ? "居中" : "下方");
                    else pos = (i == 0) ? "左侧" : ((i == 1) ? "居中" : "右侧");
                }
                else
                {
                    if (i == 0) pos = isVertical ? "顶部" : "最左";
                    else if (i == count - 1) pos = isVertical ? "底部" : "最右";
                    else pos = "位置 " + (i + 1);
                }

                m.PositionTag = pos;

                string roleText;
                if (count == 1)
                {
                    roleText = m.IsPrimary ? "主屏" : pos;
                }
                else
                {
                    roleText = m.IsPrimary ? ("主屏·" + pos) : pos;
                }

                m.DisplayLabel = string.Format("显示器 {0} ({1}) · {2}×{3}",
                    m.DisplayNumber, roleText, m.Bounds.Width, m.Bounds.Height);
            }
        }
    }

    internal static class ConfigStore
    {
        public const int DefaultLoopCrossfadeMs = 1500;

        public static int ClampLoopCrossfadeMs(int ms)
        {
            if (ms < 0) return 0;
            if (ms > 5000) return 5000;
            return ms;
        }

        public static void Load(
            string path,
            out MultiScreenConfigSnapshot snapshot,
            out bool pauseOnReaper,
            out bool pauseOnMaximized,
            out int loopCrossfadeMs,
            out bool fileExisted)
        {
            bool dummySingle;
            Load(path, out snapshot, out pauseOnReaper, out pauseOnMaximized, out loopCrossfadeMs, out dummySingle, out fileExisted);
        }

        public static void Load(
            string path,
            out MultiScreenConfigSnapshot snapshot,
            out bool pauseOnReaper,
            out bool pauseOnMaximized,
            out int loopCrossfadeMs,
            out bool singleEngine,
            out bool fileExisted)
        {
            string dummySrc;
            Load(path, out snapshot, out pauseOnReaper, out pauseOnMaximized, out loopCrossfadeMs, out singleEngine, out dummySrc, out fileExisted);
        }

        public static void Load(
            string path,
            out MultiScreenConfigSnapshot snapshot,
            out bool pauseOnReaper,
            out bool pauseOnMaximized,
            out int loopCrossfadeMs,
            out bool singleEngine,
            out string sourceVideoPath,
            out bool fileExisted)
        {
            snapshot = new MultiScreenConfigSnapshot();
            snapshot.Mode = WallpaperMode.Sync;
            snapshot.PrimaryOnly = false;
            snapshot.SyncVideoPath = "";
            pauseOnReaper = true;
            pauseOnMaximized = true;
            loopCrossfadeMs = DefaultLoopCrossfadeMs;
            singleEngine = false;
            sourceVideoPath = "";
            fileExisted = File.Exists(path);

            if (!fileExisted) return;

            foreach (var raw in File.ReadAllLines(path, Encoding.UTF8))
            {
                string line = raw.Trim();
                if (line.Length == 0 || line.StartsWith("#")) continue;
                int eq = line.IndexOf('=');
                if (eq <= 0) continue;
                string k = line.Substring(0, eq).Trim();
                string v = line.Substring(eq + 1).Trim();

                if (StringComparer.OrdinalIgnoreCase.Equals(k, "video"))
                {
                    snapshot.SyncVideoPath = v;
                }
                else if (StringComparer.OrdinalIgnoreCase.Equals(k, "mode"))
                {
                    if (StringComparer.OrdinalIgnoreCase.Equals(v, "independent"))
                        snapshot.Mode = WallpaperMode.Independent;
                    else
                        snapshot.Mode = WallpaperMode.Sync;
                }
                else if (StringComparer.OrdinalIgnoreCase.Equals(k, "primary_only"))
                {
                    snapshot.PrimaryOnly = (v != "0");
                }
                else if (StringComparer.OrdinalIgnoreCase.Equals(k, "pause_on_reaper"))
                {
                    pauseOnReaper = (v != "0");
                }
                else if (StringComparer.OrdinalIgnoreCase.Equals(k, "pause_on_maximized"))
                {
                    pauseOnMaximized = (v != "0");
                }
                else if (StringComparer.OrdinalIgnoreCase.Equals(k, "loop_crossfade_ms"))
                {
                    int parsedMs;
                    if (int.TryParse(v, out parsedMs))
                    {
                        loopCrossfadeMs = ClampLoopCrossfadeMs(parsedMs);
                    }
                }
                else if (StringComparer.OrdinalIgnoreCase.Equals(k, "single_engine"))
                {
                    singleEngine = (v != "0");
                }
                else if (StringComparer.OrdinalIgnoreCase.Equals(k, "source_video"))
                {
                    sourceVideoPath = v;
                }
                else if (k.StartsWith("monitor.", StringComparison.OrdinalIgnoreCase))
                {
                    const string prefix = "monitor.";
                    const string enabledSuffix = ".enabled";
                    const string videoSuffix = ".video";

                    if (k.EndsWith(enabledSuffix, StringComparison.OrdinalIgnoreCase) &&
                        k.Length > prefix.Length + enabledSuffix.Length)
                    {
                        string dev = k.Substring(prefix.Length, k.Length - prefix.Length - enabledSuffix.Length).Trim();
                        if (!string.IsNullOrEmpty(dev))
                        {
                            MonitorConfigEntry entry = GetOrCreateEntry(snapshot, dev);
                            entry.Enabled = (v != "0");
                        }
                    }
                    else if (k.EndsWith(videoSuffix, StringComparison.OrdinalIgnoreCase) &&
                             k.Length > prefix.Length + videoSuffix.Length)
                    {
                        string dev = k.Substring(prefix.Length, k.Length - prefix.Length - videoSuffix.Length).Trim();
                        if (!string.IsNullOrEmpty(dev))
                        {
                            MonitorConfigEntry entry = GetOrCreateEntry(snapshot, dev);
                            entry.VideoPath = v;
                        }
                    }
                }
            }
        }

        public static void Save(string path, MultiScreenConfigSnapshot snapshot, bool pauseOnReaper, bool pauseOnMaximized, int loopCrossfadeMs)
        {
            Save(path, snapshot, pauseOnReaper, pauseOnMaximized, loopCrossfadeMs, false);
        }

        public static void Save(string path, MultiScreenConfigSnapshot snapshot, bool pauseOnReaper, bool pauseOnMaximized, int loopCrossfadeMs, bool singleEngine)
        {
            Save(path, snapshot, pauseOnReaper, pauseOnMaximized, loopCrossfadeMs, singleEngine, "");
        }

        public static void Save(string path, MultiScreenConfigSnapshot snapshot, bool pauseOnReaper, bool pauseOnMaximized, int loopCrossfadeMs, bool singleEngine, string sourceVideoPath)
        {
            var lines = new List<string>();
            lines.Add("video=" + (snapshot.SyncVideoPath ?? ""));
            if (!string.IsNullOrEmpty(sourceVideoPath))
            {
                lines.Add("source_video=" + sourceVideoPath);
            }
            lines.Add("mode=" + (snapshot.Mode == WallpaperMode.Independent ? "independent" : "sync"));
            lines.Add("primary_only=" + (snapshot.PrimaryOnly ? "1" : "0"));
            lines.Add("pause_on_reaper=" + (pauseOnReaper ? "1" : "0"));
            lines.Add("pause_on_maximized=" + (pauseOnMaximized ? "1" : "0"));
            lines.Add("loop_crossfade_ms=" + ClampLoopCrossfadeMs(loopCrossfadeMs));
            lines.Add("single_engine=" + (singleEngine ? "1" : "0"));

            if (snapshot.Monitors != null && snapshot.Monitors.Count > 0)
            {
                var keys = new List<string>(snapshot.Monitors.Keys);
                keys.Sort(StringComparer.OrdinalIgnoreCase);
                foreach (var key in keys)
                {
                    MonitorConfigEntry entry = snapshot.Monitors[key];
                    if (entry == null) continue;
                    string dev = !string.IsNullOrEmpty(entry.DeviceName) ? entry.DeviceName : key;
                    if (string.IsNullOrEmpty(dev)) continue;
                    lines.Add("monitor." + dev + ".enabled=" + (entry.Enabled ? "1" : "0"));
                    if (!string.IsNullOrEmpty(entry.VideoPath))
                    {
                        lines.Add("monitor." + dev + ".video=" + entry.VideoPath);
                    }
                }
            }

            File.WriteAllLines(path, lines.ToArray(), Encoding.UTF8);
        }

        private static MonitorConfigEntry GetOrCreateEntry(MultiScreenConfigSnapshot snapshot, string dev)
        {
            MonitorConfigEntry entry;
            if (!snapshot.Monitors.TryGetValue(dev, out entry) || entry == null)
            {
                entry = new MonitorConfigEntry
                {
                    DeviceName = dev,
                    Enabled = true,
                    VideoPath = ""
                };
                snapshot.Monitors[dev] = entry;
            }
            return entry;
        }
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

    // Minimal COM interfaces for Windows DirectComposition (dcomp.h vtable order)
    [ComImport, Guid("C37EA93A-E7AA-450D-B16F-9746CB0407F3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IDCompositionDevice
    {
        [PreserveSig] int Commit();
        [PreserveSig] int WaitForCommitCompletion();
        [PreserveSig] int GetFrameStatistics(IntPtr statistics);
        [PreserveSig] int CreateTargetForHwnd(IntPtr hwnd, [MarshalAs(UnmanagedType.Bool)] bool topmost, out IDCompositionTarget target);
        [PreserveSig] int CreateVisual(out IDCompositionVisual visual);
        [PreserveSig] int CreateSurface(uint width, uint height, uint pixelFormat, uint alphaMode, out IntPtr surface);
        [PreserveSig] int CreateVirtualSurface(uint initialWidth, uint initialHeight, uint pixelFormat, uint alphaMode, out IntPtr virtualSurface);
        [PreserveSig] int CreateSurfaceFromHandle(IntPtr handle, [MarshalAs(UnmanagedType.IUnknown)] out object surface);
        [PreserveSig] int CreateSurfaceFromHwnd(IntPtr hwnd, [MarshalAs(UnmanagedType.IUnknown)] out object surface);
        [PreserveSig] int CreateTranslateTransform(out IntPtr translateTransform);
        [PreserveSig] int CreateScaleTransform(out IntPtr scaleTransform);
        [PreserveSig] int CreateRotateTransform(out IntPtr rotateTransform);
        [PreserveSig] int CreateSkewTransform(out IntPtr skewTransform);
        [PreserveSig] int CreateMatrixTransform(out IntPtr matrixTransform);
        [PreserveSig] int CreateTransformGroup(IntPtr transforms, uint elements, out IntPtr transformGroup);
        [PreserveSig] int CreateTranslateTransform3D(out IntPtr translateTransform3D);
        [PreserveSig] int CreateScaleTransform3D(out IntPtr scaleTransform3D);
        [PreserveSig] int CreateRotateTransform3D(out IntPtr rotateTransform3D);
        [PreserveSig] int CreateMatrixTransform3D(out IntPtr matrixTransform3D);
        [PreserveSig] int CreateTransform3DGroup(IntPtr transforms3D, uint elements, out IntPtr transform3DGroup);
        [PreserveSig] int CreateEffectGroup(out IDCompositionEffectGroup effectGroup);
        [PreserveSig] int CreateRectangleClip(out IntPtr clip);
        [PreserveSig] int CreateAnimation(out IntPtr animation);
        [PreserveSig] int CheckDeviceState([MarshalAs(UnmanagedType.Bool)] out bool pfValid);
    }

    [ComImport, Guid("EACDD04C-117E-4E17-88F4-D1B12B0E3D89"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IDCompositionTarget
    {
        [PreserveSig] int SetRoot(IDCompositionVisual visual);
    }

    [ComImport, Guid("4D93059D-097B-4651-9A60-F0F25116E2F3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IDCompositionVisual
    {
        [PreserveSig] int SetOffsetXAnim(IntPtr animation);
        [PreserveSig] int SetOffsetX(float offsetX);
        [PreserveSig] int SetOffsetYAnim(IntPtr animation);
        [PreserveSig] int SetOffsetY(float offsetY);
        [PreserveSig] int SetTransformObj(IntPtr transform);
        [PreserveSig] int SetTransformMatrix(IntPtr matrix);
        [PreserveSig] int SetTransformParent(IDCompositionVisual visual);
        [PreserveSig] int SetEffect([MarshalAs(UnmanagedType.IUnknown)] object effect);
        [PreserveSig] int SetBitmapInterpolationMode(int interpolationMode);
        [PreserveSig] int SetBorderMode(int borderMode);
        [PreserveSig] int SetClipObj(IntPtr clip);
        [PreserveSig] int SetClipRect(IntPtr rect);
        [PreserveSig] int SetContent([MarshalAs(UnmanagedType.IUnknown)] object content);
        [PreserveSig] int AddVisual(IDCompositionVisual visual, [MarshalAs(UnmanagedType.Bool)] bool insertAbove, IDCompositionVisual referenceVisual);
        [PreserveSig] int RemoveVisual(IDCompositionVisual visual);
        [PreserveSig] int RemoveAllVisuals();
        [PreserveSig] int SetCompositeMode(int compositeMode);
    }

    [ComImport, Guid("A7929A74-E6B2-4BD6-8B95-4040119CA34D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IDCompositionEffectGroup
    {
        [PreserveSig] int SetOpacityAnim(IntPtr animation);
        [PreserveSig] int SetOpacity(float opacity);
        [PreserveSig] int SetTransform3D(IntPtr transform3D);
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

    internal sealed class WallpaperSurfaceForm : Form
    {
        private readonly bool _embedDesktop;
        public event EventHandler SurfaceResized;

        public WallpaperSurfaceForm(Native.RECT monitorRect, bool embedDesktop)
        {
            _embedDesktop = embedDesktop;
            AutoScaleMode = AutoScaleMode.None;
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

        public void EnsureHandleCreated()
        {
            if (!IsHandleCreated) CreateHandle();
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            var h = SurfaceResized;
            if (h != null) h(this, e);
        }
    }

    internal sealed class WallpaperPlayerForm : IDisposable
    {
        private const double WarmupSec = 0.450;
        private const double BakedWarmupSec = 0.620;
        private const double TailSafetySec = 0.150;
        private const double BakedTailSafetySec = 0.360;
        private const double DirectCutLeadSec = 0.320;
        private const double RearmDelayMs = 350.0;
        private const long MinRenderedFramesBeforeSwap = 4;
        private const double PostBatchSettleMinMs = 120.0;
        private const long PostBatchMinExtraFrames = 2;
        private const double PostBatchSettleFallbackMs = 220.0;

        private enum SwapState
        {
            Idle = 0,
            Prestarting = 1,
            Crossfading = 2,
            RearmPending = 3
        }

        private sealed class EngineSlot
        {
            public IMFMediaEngine Engine;
            public IMFMediaEngineEx EngineEx;
            public MediaNotifyCallback Notify;
            public IDCompositionVisual Visual;
            public IDCompositionEffectGroup Effect;
            public object BoundSurface;
            public bool MetadataReady;
            public bool LayoutApplied;
            public bool EffectAttached;
            public bool InitialFramePrimed;
            public bool ArmedAtZero;
            public bool SeekPending;
            public bool LoadFailed;
            public long SeekStartTicks;
        }

        private readonly Native.RECT _monitorRect;
        private readonly string _deviceName;
        private readonly bool _isPrimary;
        private readonly bool _embedDesktop;

        private WallpaperSurfaceForm _surfaceForm;

        private IntPtr _d3dDevicePtr;
        private IntPtr _d3dCtxPtr;
        private IMFDXGIDeviceManager _dxgiMgr;

        private IDCompositionDevice _dcompDevice;
        private IDCompositionTarget _dcompTarget;
        private IDCompositionVisual _rootVisual;
        private bool _dcompMode;
        private DirectDxvaPlayer _dxvaPlayer;
        private bool _mediaEngineVisualsAttached;
        private bool _backVisualAttached;

        private EngineSlot _front;
        private EngineSlot _back;
        private System.Windows.Forms.Timer _loopTimer;
        private SwapState _swapState;
        private readonly Stopwatch _swapStopwatch = new Stopwatch();
        private readonly Stopwatch _crossfadeStopwatch = new Stopwatch();
        private readonly Stopwatch _rearmStopwatch = new Stopwatch();

        private int _loopCrossfadeMs = ConfigStore.DefaultLoopCrossfadeMs;
        private double _activeCrossfadeMs;
        private bool _singleEngineMode;
        private double _bakedOverlapSec;
        private long _backPrestartBaseRendered;
        private bool _backPrestartStatValid;
        private double _backFirstBatchElapsedMs = -1.0;
        private long _backFirstBatchRenDelta = -1;

        private bool IsBakedPhaseLockedMode { get { return _singleEngineMode && _bakedOverlapSec > 0.1; } }

        private static double DetectBakedOverlapSec(string path)
        {
            if (string.IsNullOrEmpty(path)) return 0.0;
            try
            {
                string name = Path.GetFileNameWithoutExtension(path) ?? "";
                if (name.IndexOf("_ol1000_", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    name.IndexOf("无缝循环", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    return VideoBaker.BakedOverlapSeconds;
                }
                if (name.IndexOf("_ol500_", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    return 0.500;
                }
            }
            catch { }
            return 0.0;
        }

        private string _videoPath;
        private bool _userPaused;
        private bool _autoPaused;
        private bool _metadataReady;
        private bool _metadataEventFired;
        private bool _seamlessEnabled;
        private bool _disposed;
        private int _loadGeneration;
        private DateTime _lastDriftSyncUtc;

        public event Action<WallpaperPlayerForm> MetadataReady;

        public uint VideoWidth { get; private set; }
        public uint VideoHeight { get; private set; }
        public bool IsDirectDxvaActive { get { return _dxvaPlayer != null && _dxvaPlayer.IsHardwareDxvaActive; } }
        internal DirectDxvaPlayer DirectDxvaEngine { get { return _dxvaPlayer; } }
        public double Duration
        {
            get
            {
                if (_dxvaPlayer != null && _dxvaPlayer.IsHardwareDxvaActive) return _dxvaPlayer.Duration;
                return (_front != null && _front.Engine != null) ? _front.Engine.GetDuration() : 0;
            }
        }
        public double CurrentTime
        {
            get
            {
                if (_dxvaPlayer != null && _dxvaPlayer.IsHardwareDxvaActive) return _dxvaPlayer.CurrentTime;
                return (_front != null && _front.Engine != null) ? _front.Engine.GetCurrentTime() : 0;
            }
        }
        public bool IsEnginePaused
        {
            get
            {
                if (_dxvaPlayer != null && _dxvaPlayer.IsHardwareDxvaActive) return _dxvaPlayer.IsPaused;
                return _front == null || _front.Engine == null || _front.Engine.IsPaused();
            }
        }
        public bool IsMetadataReady { get { return _metadataReady; } }
        public bool IsAutoPaused { get { return _autoPaused; } }
        public bool IsActivelyPlaying
        {
            get
            {
                if (_dxvaPlayer != null && _dxvaPlayer.IsHardwareDxvaActive)
                    return _metadataReady && !_userPaused && !_autoPaused && !_dxvaPlayer.IsPaused;
                return _front != null && _front.Engine != null && _metadataReady && !_userPaused && !_autoPaused && !_front.Engine.IsPaused();
            }
        }
        public bool HasAudioTrack
        {
            get
            {
                if (_dxvaPlayer != null && _dxvaPlayer.IsHardwareDxvaActive) return false;
                return _front != null && _front.Engine != null && _front.Engine.HasAudio();
            }
        }
        public Native.RECT MonitorRect { get { return _monitorRect; } }
        public string DeviceName { get { return _deviceName; } }
        public bool IsPrimaryMonitor { get { return _isPrimary; } }
        public string VideoPath { get { return _videoPath; } }
        public DateTime LastDriftSyncUtc { get { return _lastDriftSyncUtc; } set { _lastDriftSyncUtc = value; } }
        public string LastError { get; private set; }
        public int SeamlessSwapCount { get; private set; }
        public double LastSwapElapsedMs { get; private set; }
        public double LastPrestartMs { get; private set; }
        public double LastBackTimeAtFadeStart { get; private set; }
        public double LastFrontRemAtSwap { get; private set; }
        public long LastBackRenderedAtSwap { get; private set; }
        public bool IsSeamlessLoopEnabled { get { return _seamlessEnabled; } }
        public bool IsBackArmed { get { return _back != null && _back.MetadataReady && _back.ArmedAtZero; } }
        public int LoopCrossfadeMs { get { return _loopCrossfadeMs; } }
        public bool IsDCompMode { get { return _dcompMode; } }
        public int CrossfadeStepsObserved { get; private set; }
        public readonly List<uint> EventLog = new List<uint>();
        public readonly List<double> SwapDurationsMs = new List<double>();

        public WallpaperPlayerForm(Native.RECT monitorRect, string videoPath, bool embedDesktop)
            : this(monitorRect, "", false, videoPath, embedDesktop)
        {
        }

        public WallpaperPlayerForm(Native.RECT monitorRect, string deviceName, bool isPrimary, string videoPath, bool embedDesktop)
        {
            _monitorRect = monitorRect;
            _deviceName = deviceName ?? "";
            _isPrimary = isPrimary;
            _videoPath = videoPath ?? "";
            _bakedOverlapSec = DetectBakedOverlapSec(_videoPath);
            _embedDesktop = embedDesktop;
            _lastDriftSyncUtc = DateTime.MinValue;
            _swapState = SwapState.Idle;
        }

        public void SetSingleEngineMode(bool singleEngine)
        {
            _singleEngineMode = singleEngine;
        }

        public void SetLoopCrossfadeMs(int ms)
        {
            int clamped = ConfigStore.ClampLoopCrossfadeMs(ms);
            if (_loopCrossfadeMs == clamped) return;
            _loopCrossfadeMs = clamped;
            CancelPendingSwapAndRearmBack(true);
            UpdateLoopTimerInterval();
        }

        public bool InitAndAttach(IntPtr progman, IntPtr defView, IntPtr workerW, bool isWin11Raised, int virtLeft, int virtTop)
        {
            _surfaceForm = new WallpaperSurfaceForm(_monitorRect, _embedDesktop);
            _surfaceForm.SurfaceResized += OnSurfaceResized;
            _surfaceForm.EnsureHandleCreated();

            _front = new EngineSlot();
            _back = new EngineSlot();

            if (_embedDesktop)
            {
                if (isWin11Raised && progman != IntPtr.Zero && defView != IntPtr.Zero)
                {
                    int relX = _monitorRect.Left - virtLeft;
                    int relY = _monitorRect.Top - virtTop;
                    var pt = new Native.POINT { X = _monitorRect.Left, Y = _monitorRect.Top };
                    if (Native.ScreenToClient(progman, ref pt))
                    {
                        relX = pt.X;
                        relY = pt.Y;
                    }

                    // Windows 11 24H2 / 26H2 RaisedDesktop: single layered child of Progman directly under SHELLDLL_DefView
                    AttachWin11RaisedSurface(_surfaceForm.Handle, progman, defView, relX, relY);
                }
                else if (workerW != IntPtr.Zero)
                {
                    int relX = _monitorRect.Left - virtLeft;
                    int relY = _monitorRect.Top - virtTop;
                    var pt = new Native.POINT { X = _monitorRect.Left, Y = _monitorRect.Top };
                    if (Native.ScreenToClient(workerW, ref pt))
                    {
                        relX = pt.X;
                        relY = pt.Y;
                    }

                    // Classic Win10 / Win11 pre-24H2 WorkerW child (remove WS_EX_LAYERED so non-layered child renders visibly)
                    AttachClassicWorkerWSurface(_surfaceForm.Handle, workerW, IntPtr.Zero, relX, relY);
                }
                else
                {
                    LastError = "Desktop wallpaper host window not found";
                    return false;
                }
            }
            else
            {
                _surfaceForm.Show();
            }

            return InitMediaEngines();
        }

        private void AttachWin11RaisedSurface(IntPtr hwnd, IntPtr progman, IntPtr insertAfter, int relX, int relY)
        {
            IntPtr style = Native.GetWindowLongPtr(hwnd, Native.GWL_STYLE);
            long newStyle = (style.ToInt64() & ~(long)(Native.WS_POPUP | Native.WS_CAPTION | Native.WS_THICKFRAME))
                            | Native.WS_CHILD | Native.WS_VISIBLE | Native.WS_CLIPSIBLINGS | Native.WS_CLIPCHILDREN;
            Native.SetWindowLongPtr(hwnd, Native.GWL_STYLE, new IntPtr(newStyle));

            IntPtr exStyle = Native.GetWindowLongPtr(hwnd, Native.GWL_EXSTYLE);
            long newEx = exStyle.ToInt64() | Native.WS_EX_LAYERED | Native.WS_EX_NOACTIVATE | Native.WS_EX_TOOLWINDOW | Native.WS_EX_TRANSPARENT;
            Native.SetWindowLongPtr(hwnd, Native.GWL_EXSTYLE, new IntPtr(newEx));
            Native.SetLayeredWindowAttributes(hwnd, 0, 255, Native.LWA_ALPHA);

            Native.SetParent(hwnd, progman);
            Native.SetWindowPos(hwnd, insertAfter, relX, relY, _monitorRect.Width, _monitorRect.Height,
                Native.SWP_NOACTIVATE | Native.SWP_SHOWWINDOW | Native.SWP_FRAMECHANGED);
        }

        private void AttachClassicWorkerWSurface(IntPtr hwnd, IntPtr workerW, IntPtr insertAfter, int relX, int relY)
        {
            IntPtr style = Native.GetWindowLongPtr(hwnd, Native.GWL_STYLE);
            long newStyle = (style.ToInt64() & ~(long)(Native.WS_POPUP | Native.WS_CAPTION)) | Native.WS_CHILD | Native.WS_VISIBLE;
            Native.SetWindowLongPtr(hwnd, Native.GWL_STYLE, new IntPtr(newStyle));

            IntPtr exStyle = Native.GetWindowLongPtr(hwnd, Native.GWL_EXSTYLE);
            long newEx = (exStyle.ToInt64() & ~(long)Native.WS_EX_LAYERED) | Native.WS_EX_NOACTIVATE | Native.WS_EX_TOOLWINDOW | Native.WS_EX_TRANSPARENT;
            Native.SetWindowLongPtr(hwnd, Native.GWL_EXSTYLE, new IntPtr(newEx));

            Native.SetParent(hwnd, workerW);
            Native.SetWindowPos(hwnd, insertAfter, relX, relY, _monitorRect.Width, _monitorRect.Height,
                Native.SWP_NOACTIVATE | Native.SWP_SHOWWINDOW | Native.SWP_FRAMECHANGED);
        }

        private bool InitDirectComposition()
        {
            IntPtr dxgiDevPtr = IntPtr.Zero;
            bool ok = false;
            try
            {
                Guid iidDxgi = Native.IID_IDXGIDevice;
                int hr = Marshal.QueryInterface(_d3dDevicePtr, ref iidDxgi, out dxgiDevPtr);
                if (hr < 0 || dxgiDevPtr == IntPtr.Zero) return false;

                Guid iidDComp = Native.IID_IDCompositionDevice;
                hr = Native.DCompositionCreateDevice(dxgiDevPtr, ref iidDComp, out _dcompDevice);
                if (hr < 0 || _dcompDevice == null) return false;

                hr = _dcompDevice.CreateTargetForHwnd(_surfaceForm.Handle, true, out _dcompTarget);
                if (hr < 0 || _dcompTarget == null) return false;

                hr = _dcompDevice.CreateVisual(out _rootVisual);
                if (hr < 0 || _rootVisual == null) return false;

                hr = _dcompTarget.SetRoot(_rootVisual);
                if (hr < 0) return false;

                hr = _dcompDevice.Commit();
                if (hr < 0) return false;

                _mediaEngineVisualsAttached = false;
                _backVisualAttached = false;
                _dcompMode = true;
                ok = true;
                return true;
            }
            catch
            {
                return false;
            }
            finally
            {
                if (!ok)
                {
                    ReleaseDirectComposition();
                }
                if (dxgiDevPtr != IntPtr.Zero)
                {
                    try { Marshal.Release(dxgiDevPtr); } catch { }
                }
            }
        }

        private bool InitSlotVisual(EngineSlot slot)
        {
            if (slot == null || _dcompDevice == null) return false;
            int hr = _dcompDevice.CreateVisual(out slot.Visual);
            if (hr < 0 || slot.Visual == null) return false;

            hr = _dcompDevice.CreateEffectGroup(out slot.Effect);
            if (hr < 0 || slot.Effect == null) return false;

            hr = slot.Effect.SetOpacity(1.0f);
            if (hr < 0) return false;

            // Keep Visual.SetEffect(null) during steady-state playback so DWM avoids
            // offscreen intermediate surfaces; Effect is attached only during crossfade.
            slot.EffectAttached = false;
            return true;
        }

        private void ReleaseSlotDirectComposition(EngineSlot slot)
        {
            if (slot == null) return;
            try
            {
                if (slot.Visual != null)
                {
                    try { slot.Visual.SetContent(null); } catch { }
                    try { slot.Visual.SetEffect(null); } catch { }
                }
            }
            catch { }
            try { if (slot.BoundSurface != null) { Marshal.ReleaseComObject(slot.BoundSurface); slot.BoundSurface = null; } } catch { slot.BoundSurface = null; }
            try { if (slot.Effect != null) { Marshal.ReleaseComObject(slot.Effect); slot.Effect = null; } } catch { slot.Effect = null; }
            try { if (slot.Visual != null) { Marshal.ReleaseComObject(slot.Visual); slot.Visual = null; } } catch { slot.Visual = null; }
        }

        private bool EnsureMediaEngineDCompVisuals()
        {
            if (!_dcompMode || _dcompDevice == null || _rootVisual == null) return false;

            bool needBackSlot = (!_singleEngineMode) || IsBakedPhaseLockedMode;
            bool changed = false;
            int hr;

            if (!_mediaEngineVisualsAttached)
            {
                if (_front.Visual == null && !InitSlotVisual(_front)) return false;
                if (needBackSlot)
                {
                    if (_back.Visual == null && !InitSlotVisual(_back)) return false;
                    hr = _rootVisual.AddVisual(_back.Visual, false, null);
                    if (hr < 0) return false;
                    hr = _rootVisual.AddVisual(_front.Visual, true, _back.Visual);
                    if (hr < 0) return false;
                    _backVisualAttached = true;
                }
                else
                {
                    hr = _rootVisual.AddVisual(_front.Visual, false, null);
                    if (hr < 0) return false;
                    _backVisualAttached = false;
                }
                _mediaEngineVisualsAttached = true;
                changed = true;
            }
            else if (needBackSlot && !_backVisualAttached)
            {
                if (_back.Visual == null && !InitSlotVisual(_back)) return false;
                hr = _rootVisual.AddVisual(_back.Visual, false, _front.Visual);
                if (hr < 0) return false;
                _backVisualAttached = true;
                changed = true;
            }

            if (changed)
            {
                hr = _dcompDevice.Commit();
                if (hr < 0) return false;
            }
            return true;
        }

        private void ClearSlotBoundSurface(EngineSlot slot)
        {
            if (slot == null) return;
            try
            {
                if (slot.Visual != null)
                {
                    try { slot.Visual.SetContent(null); } catch { }
                    try { slot.Visual.SetEffect(null); } catch { }
                }
            }
            catch { }
            slot.EffectAttached = false;
            slot.LayoutApplied = false;
            try
            {
                if (slot.BoundSurface != null)
                {
                    Marshal.ReleaseComObject(slot.BoundSurface);
                    slot.BoundSurface = null;
                }
            }
            catch { slot.BoundSurface = null; }
        }

        private void DetachMediaEngineDCompVisuals()
        {
            if (!_mediaEngineVisualsAttached && !_backVisualAttached) return;
            try
            {
                ClearSlotBoundSurface(_front);
                ClearSlotBoundSurface(_back);
                if (_rootVisual != null)
                {
                    if (_front != null && _front.Visual != null) { try { _rootVisual.RemoveVisual(_front.Visual); } catch { } }
                    if (_back != null && _back.Visual != null) { try { _rootVisual.RemoveVisual(_back.Visual); } catch { } }
                }
                if (_dcompDevice != null) _dcompDevice.Commit();
            }
            catch { }
            _mediaEngineVisualsAttached = false;
            _backVisualAttached = false;
        }

        private void DisposeDirectDxva()
        {
            if (_dxvaPlayer != null)
            {
                try { _dxvaPlayer.Dispose(); } catch { }
                _dxvaPlayer = null;
            }
        }

        private bool TryStartDirectDxva(string path)
        {
            if (!_singleEngineMode || !_dcompMode || string.IsNullOrEmpty(path) || !File.Exists(path))
                return false;

            DisposeDirectDxva();
            DetachMediaEngineDCompVisuals();

            int w = Math.Max(1, (_surfaceForm != null && _surfaceForm.ClientSize.Width > 0) ? _surfaceForm.ClientSize.Width : _monitorRect.Width);
            int h = Math.Max(1, (_surfaceForm != null && _surfaceForm.ClientSize.Height > 0) ? _surfaceForm.ClientSize.Height : _monitorRect.Height);
            bool startPaused = _userPaused || _autoPaused;

            var dxva = new DirectDxvaPlayer();
            if (!dxva.Initialize(path, _bakedOverlapSec, w, h, startPaused, _d3dDevicePtr, _d3dCtxPtr, _dxgiMgr, _dcompDevice, _rootVisual))
            {
                string err = dxva.LastError;
                try { dxva.Dispose(); } catch { }
                if (!string.IsNullOrEmpty(err)) LastError = "DirectDXVA fallback: " + err;
                return false;
            }

            _dxvaPlayer = dxva;
            LastError = null;
            VideoWidth = dxva.VideoWidth;
            VideoHeight = dxva.VideoHeight;
            _metadataReady = true;
            _seamlessEnabled = true;

            if (!_metadataEventFired)
            {
                _metadataEventFired = true;
                var handler = MetadataReady;
                if (handler != null) handler(this);
            }
            return true;
        }

        private bool EnsureMediaEnginesCreated()
        {
            bool needBackSlot = (!_singleEngineMode) || IsBakedPhaseLockedMode;
            if (_front != null && _front.Engine != null)
            {
                if (_dcompMode) EnsureMediaEngineDCompVisuals();
                if (_dcompMode && needBackSlot && (_back == null || _back.Engine == null))
                {
                    IMFMediaEngineClassFactory backFactory = null;
                    try
                    {
                        Type ft = Type.GetTypeFromCLSID(Native.CLSID_MFMediaEngineClassFactory);
                        backFactory = (IMFMediaEngineClassFactory)Activator.CreateInstance(ft);
                        if (_back == null) _back = new EngineSlot();
                        string backErr;
                        if (!CreateEngineForSlot(backFactory, _back, false, true, out backErr))
                        {
                            ShutdownSlotEngine(_back);
                        }
                    }
                    catch { ShutdownSlotEngine(_back); }
                    finally
                    {
                        if (backFactory != null) { try { Marshal.ReleaseComObject(backFactory); } catch { } }
                    }
                }
                if (_loopTimer == null)
                {
                    _loopTimer = new System.Windows.Forms.Timer { Interval = 250 };
                    _loopTimer.Tick += OnLoopTimerTick;
                }
                return true;
            }

            IMFMediaEngineClassFactory factory = null;
            try
            {
                Type factoryType = Type.GetTypeFromCLSID(Native.CLSID_MFMediaEngineClassFactory);
                factory = (IMFMediaEngineClassFactory)Activator.CreateInstance(factoryType);

                bool dcompReady = _dcompMode && EnsureMediaEngineDCompVisuals();
                if (dcompReady)
                {
                    string frontErr;
                    if (CreateEngineForSlot(factory, _front, true, true, out frontErr))
                    {
                        if (!needBackSlot)
                        {
                            _front.Engine.SetLoop(true);
                        }
                        else
                        {
                            string backErr;
                            if (!CreateEngineForSlot(factory, _back, false, true, out backErr))
                            {
                                ShutdownSlotEngine(_back);
                            }
                        }
                    }
                    else
                    {
                        ShutdownSlotEngine(_front);
                        ReleaseDirectComposition();
                        dcompReady = false;
                    }
                }

                if (!dcompReady)
                {
                    ReleaseDirectComposition();
                    string fallbackErr;
                    if (!CreateEngineForSlot(factory, _front, true, false, out fallbackErr))
                    {
                        LastError = fallbackErr;
                        return false;
                    }
                    _front.Engine.SetLoop(true);
                }

                if (_loopTimer == null)
                {
                    _loopTimer = new System.Windows.Forms.Timer { Interval = 250 };
                    _loopTimer.Tick += OnLoopTimerTick;
                }
                return true;
            }
            catch (Exception ex)
            {
                LastError = ex.ToString();
                return false;
            }
            finally
            {
                if (factory != null)
                {
                    try { Marshal.ReleaseComObject(factory); } catch { }
                }
            }
        }

        private void ReleaseDirectComposition()
        {
            DisposeDirectDxva();
            _dcompMode = false;
            _mediaEngineVisualsAttached = false;
            _backVisualAttached = false;
            try { if (_rootVisual != null) _rootVisual.RemoveAllVisuals(); } catch { }
            ReleaseSlotDirectComposition(_front);
            ReleaseSlotDirectComposition(_back);
            try { if (_dcompTarget != null) _dcompTarget.SetRoot(null); } catch { }
            try { if (_dcompDevice != null) _dcompDevice.Commit(); } catch { }
            try { if (_rootVisual != null) { Marshal.ReleaseComObject(_rootVisual); _rootVisual = null; } } catch { _rootVisual = null; }
            try { if (_dcompTarget != null) { Marshal.ReleaseComObject(_dcompTarget); _dcompTarget = null; } } catch { _dcompTarget = null; }
            try { if (_dcompDevice != null) { Marshal.ReleaseComObject(_dcompDevice); _dcompDevice = null; } } catch { _dcompDevice = null; }
        }

        private bool InitMediaEngines()
        {
            try
            {
                // 1. Shared Hardware D3D11 device with Video Support (DXVA)
                int[] levels = { 0xb100, 0xb000, 0xa100, 0xa000 }; // 11_1, 11_0, 10_1, 10_0
                int gotLevel;
                int hr = Native.D3D11CreateDevice(
                    IntPtr.Zero, Native.D3D_DRIVER_TYPE_HARDWARE, IntPtr.Zero,
                    Native.D3D11_CREATE_DEVICE_BGRA_SUPPORT | Native.D3D11_CREATE_DEVICE_VIDEO_SUPPORT,
                    levels, levels.Length, Native.D3D11_SDK_VERSION,
                    out _d3dDevicePtr, out gotLevel, out _d3dCtxPtr);
                if (hr < 0)
                {
                    hr = Native.D3D11CreateDevice(
                        IntPtr.Zero, Native.D3D_DRIVER_TYPE_HARDWARE, IntPtr.Zero,
                        Native.D3D11_CREATE_DEVICE_BGRA_SUPPORT,
                        levels, levels.Length, Native.D3D11_SDK_VERSION,
                        out _d3dDevicePtr, out gotLevel, out _d3dCtxPtr);
                }
                if (hr < 0) { LastError = "D3D11CreateDevice failed: 0x" + hr.ToString("X8"); return false; }

                object d3dObj = Marshal.GetObjectForIUnknown(_d3dDevicePtr);
                try
                {
                    var mt = d3dObj as ID3D10Multithread;
                    if (mt != null) mt.SetMultithreadProtected(true);

                    uint resetToken;
                    hr = Native.MFCreateDXGIDeviceManager(out resetToken, out _dxgiMgr);
                    if (hr < 0) { LastError = "MFCreateDXGIDeviceManager failed: 0x" + hr.ToString("X8"); return false; }
                    hr = _dxgiMgr.ResetDevice(d3dObj, resetToken);
                    if (hr < 0) { LastError = "ResetDevice failed: 0x" + hr.ToString("X8"); return false; }
                }
                finally
                {
                    try { Marshal.ReleaseComObject(d3dObj); } catch { }
                }

                // 2. DirectComposition root (used by both DirectDxvaPlayer and IMFMediaEngine)
                bool dcompReady = InitDirectComposition();

                // 3. In Ultra-Low-Power Single-Engine mode with DComp, prefer the Direct DXVA Zero-Copy Loop Engine
                //    (ZERO IMFMediaEngine instances created -> dramatically lower RAM/VRAM & zero visual-swap hitch!).
                bool triedDirectDxva = false;
                if (_singleEngineMode && dcompReady && !string.IsNullOrEmpty(_videoPath) && File.Exists(_videoPath))
                {
                    triedDirectDxva = true;
                    if (TryStartDirectDxva(_videoPath))
                    {
                        return true;
                    }
                }

                // 4. Dual-engine crossfade mode OR fallback if DirectDxvaPlayer cannot decode the video
                if (!EnsureMediaEnginesCreated())
                    return false;

                LoadVideoCore(_videoPath, triedDirectDxva);
                return true;
            }
            catch (Exception ex)
            {
                LastError = ex.ToString();
                return false;
            }
        }

        private bool CreateEngineForSlot(IMFMediaEngineClassFactory factory, EngineSlot slot, bool autoPlay, bool windowlessSwapchain, out string err)
        {
            err = null;
            IMFAttributes attrs = null;
            try
            {
                int hr = Native.MFCreateAttributes(out attrs, 4);
                if (hr < 0) { err = "MFCreateAttributes failed: 0x" + hr.ToString("X8"); return false; }

                slot.Notify = new MediaNotifyCallback();
                EngineSlot capturedSlot = slot;
                slot.Notify.OnEvent += (ev, p1, p2) => HandleMediaEvent(capturedSlot, ev, p1, p2);

                Guid kCb = Native.MF_MEDIA_ENGINE_CALLBACK;
                Guid kDxgi = Native.MF_MEDIA_ENGINE_DXGI_MANAGER;

                attrs.SetUnknown(ref kCb, slot.Notify);
                attrs.SetUnknown(ref kDxgi, _dxgiMgr);

                if (!windowlessSwapchain)
                {
                    Guid kHwnd = Native.MF_MEDIA_ENGINE_PLAYBACK_HWND;
                    attrs.SetUINT64(ref kHwnd, (ulong)_surfaceForm.Handle.ToInt64());
                }

                hr = factory.CreateInstance(0, attrs, out slot.Engine);
                if (hr < 0) { err = "MediaEngine CreateInstance failed: 0x" + hr.ToString("X8"); return false; }

                slot.EngineEx = slot.Engine as IMFMediaEngineEx;
                if (windowlessSwapchain)
                {
                    if (slot.EngineEx == null)
                    {
                        err = "IMFMediaEngineEx not available";
                        return false;
                    }
                    hr = slot.EngineEx.EnableWindowlessSwapchainMode(true);
                    if (hr < 0)
                    {
                        err = "EnableWindowlessSwapchainMode failed: 0x" + hr.ToString("X8");
                        return false;
                    }
                }

                slot.Engine.SetMuted(true);
                slot.Engine.SetVolume(0.0);
                slot.Engine.SetLoop(!windowlessSwapchain);
                slot.Engine.SetAutoPlay(autoPlay);

                // Disable unnecessary time-update timer callbacks to save CPU wakeups
                if (slot.EngineEx != null) slot.EngineEx.EnableTimeUpdateTimer(false);
                return true;
            }
            finally
            {
                if (attrs != null)
                {
                    try { Marshal.ReleaseComObject(attrs); } catch { }
                }
            }
        }

        private void BindSlotSurface(EngineSlot slot)
        {
            if (!_dcompMode || _dcompDevice == null || slot == null || slot.EngineEx == null || slot.Visual == null)
                return;

            IntPtr hSwap = IntPtr.Zero;
            object surf = null;
            try
            {
                int hr = slot.EngineEx.GetVideoSwapchainHandle(out hSwap);
                if (hr != 0 || hSwap == IntPtr.Zero) return;

                int chr = _dcompDevice.CreateSurfaceFromHandle(hSwap, out surf);
                if (chr >= 0 && surf != null)
                {
                    int shr = slot.Visual.SetContent(surf);
                    if (shr >= 0)
                    {
                        if (slot.BoundSurface != null)
                        {
                            try { Marshal.ReleaseComObject(slot.BoundSurface); } catch { }
                        }
                        slot.BoundSurface = surf;
                        surf = null;
                        _dcompDevice.Commit();
                    }
                }
            }
            catch { }
            finally
            {
                if (hSwap != IntPtr.Zero)
                {
                    Native.CloseHandle(hSwap);
                }
                if (surf != null)
                {
                    try { Marshal.ReleaseComObject(surf); } catch { }
                }
            }
        }

        public void LoadVideo(string path)
        {
            LoadVideoCore(path, false);
        }

        private void LoadVideoCore(string path, bool skipDirectDxva)
        {
            Interlocked.Increment(ref _loadGeneration);
            _swapState = SwapState.Idle;
            _backFirstBatchElapsedMs = -1.0;
            _backFirstBatchRenDelta = -1;
            DisposeDirectDxva();
            RestoreDCompOpacity();
            StopLoopTimer();

            _videoPath = path ?? "";
            _bakedOverlapSec = DetectBakedOverlapSec(_videoPath);
            _metadataReady = false;
            _metadataEventFired = false;
            _seamlessEnabled = false;
            _lastDriftSyncUtc = DateTime.MinValue;

            ResetSlotForLoad(_front);
            ResetSlotForLoad(_back);

            if (string.IsNullOrEmpty(_videoPath) || !File.Exists(_videoPath))
            {
                LastError = "File not found: " + _videoPath;
                return;
            }

            if (!skipDirectDxva && _singleEngineMode && _dcompMode)
            {
                if (TryStartDirectDxva(_videoPath))
                {
                    ShutdownSlotEngine(_front);
                    ShutdownSlotEngine(_back);
                    return;
                }
            }

            if (!EnsureMediaEnginesCreated())
            {
                return;
            }

            if (_front != null && _front.Engine != null)
            {
                bool shouldPause = _userPaused || _autoPaused;
                bool needBackSlot = _dcompMode && ((!_singleEngineMode) || IsBakedPhaseLockedMode) && _back != null && _back.Engine != null;
                bool useNativeLoop = !needBackSlot;
                _front.Engine.SetAutoPlay(!shouldPause);
                _front.Engine.SetLoop(useNativeLoop);
                int hr = _front.Engine.SetSource(_videoPath);
                if (hr < 0)
                {
                    LastError = "SetSource failed: 0x" + hr.ToString("X8");
                    return;
                }
                LastError = null;

                if (needBackSlot)
                {
                    _back.Engine.SetAutoPlay(false);
                    _back.Engine.SetLoop(false);
                    int bhr = _back.Engine.SetSource(_videoPath);
                    if (bhr < 0)
                    {
                        _back.LoadFailed = true;
                        _back.MetadataReady = false;
                        _back.ArmedAtZero = false;
                    }
                }
            }
        }

        private static void ResetSlotForLoad(EngineSlot slot)
        {
            if (slot == null) return;
            slot.MetadataReady = false;
            slot.LayoutApplied = false;
            slot.InitialFramePrimed = false;
            slot.ArmedAtZero = false;
            slot.SeekPending = false;
            slot.LoadFailed = false;
            slot.SeekStartTicks = 0;
            if (slot.Engine != null)
            {
                try { slot.Engine.Pause(); } catch { }
            }
        }

        public void SeekTo(double seconds)
        {
            if (double.IsNaN(seconds) || double.IsInfinity(seconds)) return;
            if (_dxvaPlayer != null && _dxvaPlayer.IsHardwareDxvaActive)
            {
                _dxvaPlayer.SeekTo(seconds);
                return;
            }
            if (_front == null || _front.Engine == null || !_metadataReady) return;

            CancelPendingSwapAndRearmBack(true);

            double dur = Duration;
            double target = seconds;
            if (dur > 0.1 && !double.IsNaN(dur) && !double.IsInfinity(dur))
            {
                target = target % dur;
                if (target < 0) target += dur;
                if (target >= dur - 0.05) target = 0.0;
            }
            else if (target < 0)
            {
                target = 0.0;
            }

            try
            {
                _front.Engine.SetCurrentTime(target);
                if (!_userPaused && !_autoPaused && _front.Engine.IsPaused())
                {
                    _front.Engine.Play();
                }
            }
            catch { }

            UpdateLoopTimerInterval();
        }

        private void RestoreDCompOpacity()
        {
            if (!_dcompMode || _dcompDevice == null) return;
            try
            {
                bool changed = false;
                if (_front != null && _front.EffectAttached && _front.Visual != null)
                {
                    _front.Visual.SetEffect(null);
                    _front.EffectAttached = false;
                    changed = true;
                }
                if (_back != null && _back.EffectAttached && _back.Visual != null)
                {
                    _back.Visual.SetEffect(null);
                    _back.EffectAttached = false;
                    changed = true;
                }
                if (_front != null && _front.Effect != null) _front.Effect.SetOpacity(1.0f);
                if (_back != null && _back.Effect != null) _back.Effect.SetOpacity(1.0f);
                if (changed) _dcompDevice.Commit();
            }
            catch { }
        }

        private void CancelPendingSwapAndRearmBack(bool rearmAtZero)
        {
            RestoreDCompOpacity();
            if (_swapState == SwapState.Idle) return;

            _swapState = SwapState.Idle;
            _backFirstBatchElapsedMs = -1.0;
            _backFirstBatchRenDelta = -1;
            if (_back != null && _back.Engine != null)
            {
                try
                {
                    if (!_back.Engine.IsPaused())
                        _back.Engine.Pause();
                    if (rearmAtZero && _back.MetadataReady)
                    {
                        _back.ArmedAtZero = false;
                        _back.SeekPending = true;
                        _back.SeekStartTicks = Stopwatch.GetTimestamp();
                        _back.Engine.SetCurrentTime(0.0);
                    }
                }
                catch { }
            }
        }

        private double GetEffectiveFadeSeconds(double dur)
        {
            // In baked phase-locked mode, _front (dur - 1.0 + dt) and _back (0 + dt) are already pixel-identical!
            // Using a pure 0ms atomic DComp visual swap (with NO SetEffect attachment) avoids Intel Arc's
            // hardware-overlay -> 3D-shader pipeline switch flash completely.
            if (IsBakedPhaseLockedMode) return 0.0;
            if (!_dcompMode || _loopCrossfadeMs <= 0) return 0.0;
            if (double.IsNaN(dur) || double.IsInfinity(dur) || dur <= 0.6) return 0.0;
            return Math.Min(_loopCrossfadeMs / 1000.0, Math.Max(0.0, (dur - 0.6) * 0.35));
        }

        private double GetTriggerLeadSeconds(double dur, double effFadeSec)
        {
            if (IsBakedPhaseLockedMode)
            {
                // Start _back ~18ms ahead of the 1.000s pixel-identical overlap tail (dur - 1.018s) to
                // compensate for 15.6ms WinForms timer granularity + ~5ms MediaEngine Play() startup lag,
                // centering phase lock near 0ms (<15ms) while leaving >700ms margin before EOF drain.
                return Math.Min(_bakedOverlapSec + 0.018, Math.Max(0.20, dur * 0.35));
            }
            return effFadeSec > 0.01 ? (effFadeSec + WarmupSec + TailSafetySec) : DirectCutLeadSec;
        }

        private void HandleMediaEvent(EngineSlot slot, uint ev, UIntPtr param1, uint param2)
        {
            if (slot == _front || ev == Native.MF_EVENT_ERROR)
            {
                lock (EventLog)
                {
                    if (EventLog.Count < 32) EventLog.Add(ev);
                }
            }

            if (ev == Native.MF_EVENT_LOADEDMETADATA || ev == Native.MF_EVENT_CANPLAY || ev == Native.MF_EVENT_FIRSTFRAMEREADY || ev == Native.MF_EVENT_FORMATCHANGE)
            {
                int eventGen = Interlocked.CompareExchange(ref _loadGeneration, 0, 0);
                InvokeOnUiThread(eventGen, () =>
                {
                    slot.MetadataReady = true;
                    // Only bind video stream / DComp swapchain surface once BoundSurface actually succeeds
                    // (at LOADEDMETADATA the swapchain handle is not ready yet; FIRSTFRAMEREADY succeeds).
                    bool needBind = !slot.LayoutApplied || (_dcompMode && slot.BoundSurface == null) || ev == Native.MF_EVENT_FORMATCHANGE;
                    if (needBind)
                    {
                        UpdateVideoLayout(slot);
                    }

                    if (slot == _front)
                    {
                        slot.InitialFramePrimed = true;
                        _metadataReady = true;
                        UpdateSeamlessMode();
                        ApplyPlaybackState();
                        if (!_metadataEventFired)
                        {
                            _metadataEventFired = true;
                            var handler = MetadataReady;
                            if (handler != null) handler(this);
                        }
                    }
                    else if (slot == _back)
                    {
                        if (_swapState != SwapState.Prestarting && _swapState != SwapState.Crossfading)
                        {
                            try
                            {
                                if (slot.Engine != null && !slot.Engine.IsPaused())
                                    slot.Engine.Pause();
                            }
                            catch { }

                            // Force Media Foundation to submit frame 0 to swapchain once on initial load
                            if (!slot.InitialFramePrimed && (ev == Native.MF_EVENT_LOADEDMETADATA || ev == Native.MF_EVENT_CANPLAY))
                            {
                                slot.InitialFramePrimed = true;
                                if (slot.Engine != null && !slot.SeekPending)
                                {
                                    try
                                    {
                                        slot.ArmedAtZero = false;
                                        slot.SeekPending = true;
                                        slot.SeekStartTicks = Stopwatch.GetTimestamp();
                                        slot.Engine.SetCurrentTime(0.0);
                                    }
                                    catch
                                    {
                                        slot.SeekPending = false;
                                        slot.ArmedAtZero = true;
                                    }
                                }
                            }
                            else if (!slot.SeekPending)
                            {
                                slot.ArmedAtZero = true;
                            }
                        }
                        if (_metadataReady)
                        {
                            UpdateSeamlessMode();
                        }
                    }
                });
            }
            else if (ev == Native.MF_EVENT_SEEKED)
            {
                int eventGen = Interlocked.CompareExchange(ref _loadGeneration, 0, 0);
                InvokeOnUiThread(eventGen, () =>
                {
                    if (slot == _front)
                    {
                        UpdateLoopTimerInterval();
                    }
                    else if (slot == _back && slot.SeekPending)
                    {
                        slot.SeekPending = false;
                        if (_swapState == SwapState.Idle)
                        {
                            try
                            {
                                if (slot.Engine != null && !slot.Engine.IsPaused())
                                    slot.Engine.Pause();
                            }
                            catch { }
                            slot.ArmedAtZero = true;
                        }
                    }
                });
            }
            else if (ev == Native.MF_EVENT_ENDED)
            {
                int eventGen = Interlocked.CompareExchange(ref _loadGeneration, 0, 0);
                InvokeOnUiThread(eventGen, () =>
                {
                    if (slot == _front && _seamlessEnabled && !_userPaused && !_autoPaused && _swapState == SwapState.Idle)
                    {
                        BeginPrestart(0.0);
                    }
                });
            }
            else if (ev == Native.MF_EVENT_ERROR)
            {
                LastError = "MediaEngine error event param1=" + param1 + " param2=0x" + param2.ToString("X8");
                int eventGen = Interlocked.CompareExchange(ref _loadGeneration, 0, 0);
                InvokeOnUiThread(eventGen, () =>
                {
                    if (slot != null)
                    {
                        slot.LoadFailed = true;
                        slot.ArmedAtZero = false;
                        if (slot == _back)
                        {
                            UpdateSeamlessMode();
                        }
                    }
                });
            }
        }

        private void InvokeOnUiThread(int eventGen, Action action)
        {
            WallpaperSurfaceForm host = _surfaceForm;
            if (host == null) return;
            try
            {
                if (host.IsHandleCreated && !host.IsDisposed)
                {
                    host.BeginInvoke((Action)(() =>
                    {
                        if (_disposed || host.IsDisposed) return;
                        if (eventGen != Interlocked.CompareExchange(ref _loadGeneration, 0, 0)) return;
                        action();
                    }));
                }
            }
            catch { }
        }

        private void UpdateSeamlessMode()
        {
            if (_front == null || _front.Engine == null || !_metadataReady)
            {
                CancelPendingSwapAndRearmBack(false);
                _seamlessEnabled = false;
                StopLoopTimer();
                return;
            }

            double dur = _front.Engine.GetDuration();
            bool wantPingPong = (!_singleEngineMode) || IsBakedPhaseLockedMode;
            bool canPingPong = (wantPingPong && _dcompMode && _back != null && _back.Engine != null && !_back.LoadFailed && !double.IsNaN(dur) && !double.IsInfinity(dur) && dur >= 1.5);
            if (canPingPong)
            {
                _seamlessEnabled = true;
                try { _front.Engine.SetLoop(false); } catch { }
                try { _back.Engine.SetLoop(false); } catch { }
                UpdateLoopTimerInterval();
            }
            else
            {
                CancelPendingSwapAndRearmBack(false);
                _seamlessEnabled = false;
                try { _front.Engine.SetLoop(true); } catch { }
                StopLoopTimer();
            }
        }

        private void OnLoopTimerTick(object sender, EventArgs e)
        {
            if (_disposed || _front == null || _front.Engine == null)
            {
                StopLoopTimer();
                return;
            }
            if (_userPaused || _autoPaused || !_seamlessEnabled || !_metadataReady)
            {
                if (_swapState == SwapState.Prestarting || _swapState == SwapState.Crossfading)
                {
                    _swapState = SwapState.Idle;
                    _backFirstBatchElapsedMs = -1.0;
                    _backFirstBatchRenDelta = -1;
                    RestoreDCompOpacity();
                }
                StopLoopTimer();
                return;
            }

            CheckBackSeekFallback();

            if (_swapState == SwapState.Idle)
            {
                if (_front.Engine.IsSeeking())
                {
                    SetLoopTimerInterval(12);
                    return;
                }

                double dur = _front.Engine.GetDuration();
                double cur = _front.Engine.GetCurrentTime();
                if (double.IsNaN(dur) || double.IsInfinity(dur) || dur < 1.5 || double.IsNaN(cur) || double.IsInfinity(cur))
                {
                    SetLoopTimerInterval(250);
                    return;
                }

                double effFadeSec = GetEffectiveFadeSeconds(dur);
                double triggerLead = GetTriggerLeadSeconds(dur, effFadeSec);
                double rem = dur - cur;
                double distToTrigger = rem - triggerLead;

                if (rem <= triggerLead || _front.Engine.IsEnded())
                {
                    double clampedFadeSec = effFadeSec;
                    if (!IsBakedPhaseLockedMode && effFadeSec > 0.01 && rem < clampedFadeSec + WarmupSec + TailSafetySec)
                    {
                        clampedFadeSec = Math.Max(0.0, rem - WarmupSec - TailSafetySec);
                    }
                    BeginPrestart(clampedFadeSec);
                }
                else if (distToTrigger <= 0.65)
                {
                    SetLoopTimerInterval(10);
                }
                else
                {
                    int nextMs = Math.Min(1000, Math.Max(120, (int)((distToTrigger - 0.50) * 1000.0)));
                    if (_back != null && _back.SeekPending) nextMs = Math.Min(nextMs, 100);
                    SetLoopTimerInterval(nextMs);
                }
            }
            else if (_swapState == SwapState.Prestarting)
            {
                if (_back == null || _back.Engine == null)
                {
                    RestoreDCompOpacity();
                    _swapState = SwapState.Idle;
                    _backFirstBatchElapsedMs = -1.0;
                    _backFirstBatchRenDelta = -1;
                    UpdateLoopTimerInterval();
                    return;
                }

                double elapsedMs = _swapStopwatch.Elapsed.TotalMilliseconds;
                double backTime = _back.Engine.GetCurrentTime();
                double frontDur = _front != null && _front.Engine != null ? _front.Engine.GetDuration() : 0.0;
                double frontCur = _front != null && _front.Engine != null ? _front.Engine.GetCurrentTime() : 0.0;
                double frontRem = (frontDur > 0.1 && !double.IsNaN(frontDur) && !double.IsNaN(frontCur)) ? (frontDur - frontCur) : 0.0;
                bool frontEnded = (_front != null && _front.Engine != null && _front.Engine.IsEnded());

                // Wait until _back's hardware decoder is genuinely rolling (multiple frames presented)
                // AND its DComp surface is already bound & committed before revealing it!
                if (_dcompMode && _back.BoundSurface == null)
                {
                    UpdateVideoLayout(_back);
                }
                bool surfaceReady = (!_dcompMode) || (_back.BoundSurface != null);
                double minBackTime = IsBakedPhaseLockedMode ? 0.140 : 0.090;
                double minElapsedMs = IsBakedPhaseLockedMode ? 150.0 : 90.0;
                long backRen;
                bool statOk = TryGetFramesRendered(_back, out backRen);
                long backRenDelta = -1;
                if (statOk && _backPrestartStatValid)
                {
                    backRenDelta = (backRen >= _backPrestartBaseRendered) ? (backRen - _backPrestartBaseRendered) : backRen;
                }
                // Gate on real swapchain frame submission (Cycle 2+ rearmed engines advance GetCurrentTime()
                // while swapchain stays frozen on frame 0 until the first ~270ms batch is submitted).
                // In baked phase-locked mode, also wait PostBatchSettleMinMs + extra frames after the first
                // batch so DWM has finished presenting live frames before the atomic swap (avoids 1-frame
                // stale Frame 0 double-flash). If GetStatistics fails, fall back cleanly to the clock-only gate.
                if (backRenDelta >= MinRenderedFramesBeforeSwap && _backFirstBatchElapsedMs < 0.0)
                {
                    _backFirstBatchElapsedMs = elapsedMs;
                    _backFirstBatchRenDelta = backRenDelta;
                }
                bool usePostBatchSettle = IsBakedPhaseLockedMode && _bakedOverlapSec >= 0.75;
                bool framesReady;
                if (usePostBatchSettle)
                {
                    if (backRenDelta < 0)
                    {
                        framesReady = true;
                    }
                    else if (_backFirstBatchElapsedMs >= 0.0)
                    {
                        double sinceBatchMs = elapsedMs - _backFirstBatchElapsedMs;
                        framesReady = (sinceBatchMs >= PostBatchSettleMinMs) &&
                                      ((backRenDelta >= _backFirstBatchRenDelta + PostBatchMinExtraFrames) ||
                                       (sinceBatchMs >= PostBatchSettleFallbackMs));
                    }
                    else
                    {
                        framesReady = false;
                    }
                }
                else
                {
                    framesReady = (backRenDelta < 0) || (backRenDelta >= MinRenderedFramesBeforeSwap);
                }
                bool clockRolling = (backTime >= minBackTime && elapsedMs >= minElapsedMs)
                                    || (backTime >= 0.060 && elapsedMs >= 220.0);
                bool backRolling = surfaceReady && clockRolling && framesReady;
                bool inBakedOverlap = (!IsBakedPhaseLockedMode) || (frontRem <= _bakedOverlapSec + 0.015);
                double warmupCapSec = IsBakedPhaseLockedMode
                    ? Math.Min(BakedWarmupSec, Math.Max(0.32, _bakedOverlapSec - 0.36))
                    : WarmupSec;
                bool warmupTimedOut = (elapsedMs >= (warmupCapSec * 1000.0 - 20.0));
                double tailSafety = usePostBatchSettle ? BakedTailSafetySec : TailSafetySec;
                bool mustStartNow = frontEnded || (frontRem <= (_activeCrossfadeMs / 1000.0) + tailSafety);

                bool prestartReady = (backRolling && inBakedOverlap) || warmupTimedOut || mustStartNow;
                if (prestartReady)
                {
                    if (_dcompMode && _back.BoundSurface == null)
                    {
                        UpdateVideoLayout(_back);
                    }

                    LastPrestartMs = elapsedMs;
                    LastBackTimeAtFadeStart = backTime;
                    LastBackRenderedAtSwap = backRenDelta >= 0 ? backRenDelta : 0;

                    if (_dcompMode && _activeCrossfadeMs > 10.0)
                    {
                        // Clamp fade duration if front is close to EOF so front never freezes before swap
                        if (frontRem > 0.05 && frontRem - TailSafetySec < (_activeCrossfadeMs / 1000.0))
                        {
                            _activeCrossfadeMs = Math.Max(80.0, (frontRem - TailSafetySec) * 1000.0);
                        }
                        if (_front != null && _front.Visual != null && _front.Effect != null && !_front.EffectAttached)
                        {
                            _front.Effect.SetOpacity(1.0f);
                            _front.Visual.SetEffect(_front.Effect);
                            _front.EffectAttached = true;
                        }
                        _swapState = SwapState.Crossfading;
                        _crossfadeStopwatch.Restart();
                        SetLoopTimerInterval(10);
                    }
                    else
                    {
                        PerformAtomicSwap(elapsedMs);
                    }
                }
                else
                {
                    SetLoopTimerInterval(10);
                }
            }
            else if (_swapState == SwapState.Crossfading)
            {
                if (!_dcompMode || _dcompDevice == null || _front == null || _back == null || _front.Effect == null || _back.Effect == null)
                {
                    RestoreDCompOpacity();
                    _swapState = SwapState.Idle;
                    UpdateLoopTimerInterval();
                    return;
                }

                double fadeMs = _crossfadeStopwatch.Elapsed.TotalMilliseconds;
                double t = (_activeCrossfadeMs > 1.0) ? (fadeMs / _activeCrossfadeMs) : 1.0;
                bool frontEnded = (_front.Engine != null && _front.Engine.IsEnded());
                if (t >= 1.0 || frontEnded)
                {
                    PerformAtomicSwap(_swapStopwatch.Elapsed.TotalMilliseconds);
                }
                else
                {
                    double clamped = t < 0.0 ? 0.0 : t;
                    float u = (float)(clamped * clamped * (3.0 - 2.0 * clamped));
                    float opacity = 1.0f - u;
                    if (opacity < 0.0f) opacity = 0.0f;
                    if (opacity > 1.0f) opacity = 1.0f;
                    _front.Effect.SetOpacity(opacity);
                    _dcompDevice.Commit();
                    CrossfadeStepsObserved++;
                    SetLoopTimerInterval(10);
                }
            }
            else if (_swapState == SwapState.RearmPending)
            {
                if (_rearmStopwatch.Elapsed.TotalMilliseconds >= RearmDelayMs)
                {
                    FinishRearm();
                }
                else
                {
                    SetLoopTimerInterval(25);
                }
            }
        }

        private void CheckBackSeekFallback()
        {
            if (_back != null && _back.SeekPending)
            {
                double elapsedMs = (Stopwatch.GetTimestamp() - _back.SeekStartTicks) * 1000.0 / Stopwatch.Frequency;
                if (elapsedMs >= 400.0)
                {
                    _back.SeekPending = false;
                    if (_swapState == SwapState.Idle)
                    {
                        try
                        {
                            if (_back.Engine != null && !_back.Engine.IsPaused())
                                _back.Engine.Pause();
                        }
                        catch { }
                        _back.ArmedAtZero = true;
                    }
                }
            }
        }

        private void BeginPrestart(double effFadeSec)
        {
            CheckBackSeekFallback();

            if (_back != null && _back.Engine != null && _back.MetadataReady && _back.ArmedAtZero)
            {
                try
                {
                    // Only bind layout/surface if not already bound; avoid DComp surface recreation hitch
                    if (_back.BoundSurface == null)
                    {
                        UpdateVideoLayout(_back);
                    }
                    _back.Engine.SetLoop(false);
                    _back.Engine.SetAutoPlay(false);
                    long baseRen;
                    _backPrestartStatValid = TryGetFramesRendered(_back, out baseRen);
                    _backPrestartBaseRendered = _backPrestartStatValid ? baseRen : 0;
                    int hr = _back.Engine.Play();
                    if (hr >= 0)
                    {
                        _activeCrossfadeMs = (effFadeSec > 0.01) ? (effFadeSec * 1000.0) : 0.0;
                        _back.ArmedAtZero = false;
                        _backFirstBatchElapsedMs = -1.0;
                        _backFirstBatchRenDelta = -1;
                        _swapState = SwapState.Prestarting;
                        _swapStopwatch.Restart();
                        SetLoopTimerInterval(10);
                        return;
                    }
                }
                catch { }
            }

            // Safe fallback if back engine is not ready yet
            try
            {
                if (_front != null && _front.Engine != null)
                {
                    _front.Engine.SetCurrentTime(0.0);
                    _front.Engine.Play();
                }
            }
            catch { }
            _swapState = SwapState.Idle;
            UpdateLoopTimerInterval();
        }

        private void PerformAtomicSwap(double elapsedMs)
        {
            if (!_dcompMode || _dcompDevice == null || _rootVisual == null || _front == null || _back == null || _front.Visual == null || _back.Visual == null)
            {
                RestoreDCompOpacity();
                _swapState = SwapState.Idle;
                UpdateLoopTimerInterval();
                return;
            }

            double frontDur = _front.Engine != null ? _front.Engine.GetDuration() : 0.0;
            double frontCur = _front.Engine != null ? _front.Engine.GetCurrentTime() : 0.0;
            LastFrontRemAtSwap = (frontDur > 0.1 && !double.IsNaN(frontDur) && !double.IsNaN(frontCur)) ? (frontDur - frontCur) : 0.0;
            long swapBackRen;
            if (_backPrestartStatValid && TryGetFramesRendered(_back, out swapBackRen))
            {
                LastBackRenderedAtSwap = (swapBackRen >= _backPrestartBaseRendered) ? (swapBackRen - _backPrestartBaseRendered) : swapBackRen;
            }

            // Atomic visual reorder + detach opacity effects in a single DirectComposition Commit (zero flicker, enables MPO)
            _rootVisual.RemoveVisual(_front.Visual);
            _rootVisual.AddVisual(_front.Visual, false, _back.Visual);
            if (_front.EffectAttached)
            {
                _front.Visual.SetEffect(null);
                _front.EffectAttached = false;
            }
            if (_back.EffectAttached)
            {
                _back.Visual.SetEffect(null);
                _back.EffectAttached = false;
            }
            if (_front.Effect != null) _front.Effect.SetOpacity(1.0f);
            if (_back.Effect != null) _back.Effect.SetOpacity(1.0f);
            _dcompDevice.Commit();

            EngineSlot oldFront = _front;
            _front = _back;
            _back = oldFront;

            SeamlessSwapCount++;
            LastSwapElapsedMs = elapsedMs;
            lock (SwapDurationsMs)
            {
                if (SwapDurationsMs.Count < 64) SwapDurationsMs.Add(elapsedMs);
            }

            _swapState = SwapState.RearmPending;
            _rearmStopwatch.Restart();
            SetLoopTimerInterval(16);
        }

        private static bool TryGetFramesRendered(EngineSlot slot, out long frames)
        {
            frames = 0;
            if (slot == null || slot.EngineEx == null) return false;
            IntPtr pStat = IntPtr.Zero;
            try
            {
                pStat = Marshal.AllocCoTaskMem(24);
                for (int i = 0; i < 24; i++) Marshal.WriteByte(pStat, i, 0);
                int hr = slot.EngineEx.GetStatistics(0 /* MF_MEDIA_ENGINE_STATISTIC_FRAMES_RENDERED */, pStat);
                if (hr < 0) return false;
                ushort vt = (ushort)Marshal.ReadInt16(pStat, 0);
                switch (vt)
                {
                    case 3:  // VT_I4
                        frames = Marshal.ReadInt32(pStat, 8);
                        return true;
                    case 19: // VT_UI4
                        frames = (uint)Marshal.ReadInt32(pStat, 8);
                        return true;
                    case 20: // VT_I8
                        frames = Marshal.ReadInt64(pStat, 8);
                        return true;
                    case 21: // VT_UI8
                        frames = (long)(ulong)Marshal.ReadInt64(pStat, 8);
                        return true;
                    default:
                        return false;
                }
            }
            catch
            {
                return false;
            }
            finally
            {
                if (pStat != IntPtr.Zero)
                {
                    try { Native.PropVariantClear(pStat); } catch { }
                    Marshal.FreeCoTaskMem(pStat);
                }
            }
        }

        private void FinishRearm()
        {
            if (_back != null && _back.Engine != null)
            {
                try
                {
                    _back.Engine.Pause();
                    _back.ArmedAtZero = false;
                    _back.SeekPending = true;
                    _back.SeekStartTicks = Stopwatch.GetTimestamp();
                    _back.Engine.SetCurrentTime(0.0);
                }
                catch { }
            }
            _swapState = SwapState.Idle;
            UpdateLoopTimerInterval();
        }

        private void UpdateLoopTimerInterval()
        {
            if (_disposed || _front == null || _front.Engine == null || _userPaused || _autoPaused || !_seamlessEnabled || !_metadataReady)
            {
                StopLoopTimer();
                return;
            }
            if (_swapState != SwapState.Idle)
            {
                SetLoopTimerInterval(_swapState == SwapState.RearmPending ? 25 : 10);
                return;
            }

            double dur = _front.Engine.GetDuration();
            double cur = _front.Engine.GetCurrentTime();
            if (double.IsNaN(dur) || double.IsInfinity(dur) || dur < 1.5 || double.IsNaN(cur) || double.IsInfinity(cur))
            {
                SetLoopTimerInterval(250);
                return;
            }

            double effFadeSec = GetEffectiveFadeSeconds(dur);
            double triggerLead = GetTriggerLeadSeconds(dur, effFadeSec);
            double rem = dur - cur;
            double distToTrigger = rem - triggerLead;

            if (distToTrigger <= 0.65)
            {
                SetLoopTimerInterval(10);
            }
            else
            {
                int nextMs = Math.Min(1000, Math.Max(120, (int)((distToTrigger - 0.50) * 1000.0)));
                if (_back != null && _back.SeekPending) nextMs = Math.Min(nextMs, 100);
                SetLoopTimerInterval(nextMs);
            }
        }

        private void SetLoopTimerInterval(int ms)
        {
            if (_loopTimer == null || _disposed) return;
            if (ms < 1) ms = 1;
            if (_loopTimer.Interval != ms)
                _loopTimer.Interval = ms;
            if (!_loopTimer.Enabled)
                _loopTimer.Start();
        }

        private void StopLoopTimer()
        {
            if (_loopTimer != null && _loopTimer.Enabled)
                _loopTimer.Stop();
        }

        private void OnSurfaceResized(object sender, EventArgs e)
        {
            if (_front != null) _front.LayoutApplied = false;
            if (_back != null) _back.LayoutApplied = false;
            UpdateVideoLayout();
        }

        public void UpdateVideoLayout()
        {
            if (_dxvaPlayer != null && _dxvaPlayer.IsHardwareDxvaActive)
            {
                int w = Math.Max(1, (_surfaceForm != null && _surfaceForm.ClientSize.Width > 0) ? _surfaceForm.ClientSize.Width : _monitorRect.Width);
                int h = Math.Max(1, (_surfaceForm != null && _surfaceForm.ClientSize.Height > 0) ? _surfaceForm.ClientSize.Height : _monitorRect.Height);
                _dxvaPlayer.Resize(w, h);
                return;
            }
            UpdateVideoLayout(_front);
            UpdateVideoLayout(_back);
        }

        private void UpdateVideoLayout(EngineSlot slot)
        {
            if (slot == null || slot.Engine == null || slot.EngineEx == null || _surfaceForm == null || !slot.MetadataReady) return;
            uint vw, vh;
            if (slot.Engine.GetNativeVideoSize(out vw, out vh) == 0 && vw > 0 && vh > 0)
            {
                if (slot == _front || VideoWidth == 0 || VideoHeight == 0)
                {
                    VideoWidth = vw;
                    VideoHeight = vh;
                }

                int w = Math.Max(1, _surfaceForm.ClientSize.Width > 0 ? _surfaceForm.ClientSize.Width : _monitorRect.Width);
                int h = Math.Max(1, _surfaceForm.ClientSize.Height > 0 ? _surfaceForm.ClientSize.Height : _monitorRect.Height);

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
                slot.EngineEx.UpdateVideoStream(ref src, ref dst, ref border);

                if (_dcompMode)
                {
                    BindSlotSurface(slot);
                    slot.LayoutApplied = (slot.BoundSurface != null);
                }
                else
                {
                    slot.LayoutApplied = true;
                }
            }
        }

        public void SetUserPaused(bool paused)
        {
            _userPaused = paused;
            if (paused) RestoreDCompOpacity();
            ApplyPlaybackState();
        }

        public void SetAutoPaused(bool paused)
        {
            if (_autoPaused == paused) return;
            _autoPaused = paused;
            if (paused) RestoreDCompOpacity();
            ApplyPlaybackState();
        }

        private void ApplyPlaybackState()
        {
            bool shouldPause = _userPaused || _autoPaused;
            if (_dxvaPlayer != null && _dxvaPlayer.IsHardwareDxvaActive)
            {
                bool wasPlaying = !_dxvaPlayer.IsPaused;
                _dxvaPlayer.SetPaused(shouldPause);
                if (shouldPause && wasPlaying)
                {
                    try { Native.SetProcessWorkingSetSize(Process.GetCurrentProcess().Handle, (IntPtr)(-1), (IntPtr)(-1)); } catch { }
                }
                return;
            }
            if (_front == null || _front.Engine == null) return;
            if (shouldPause)
            {
                CancelPendingSwapAndRearmBack(true);
                StopLoopTimer();
                bool anyWasPlaying = false;
                if (!_front.Engine.IsPaused())
                {
                    _front.Engine.Pause();
                    anyWasPlaying = true;
                }
                if (_back != null && _back.Engine != null && !_back.Engine.IsPaused())
                {
                    _back.Engine.Pause();
                    anyWasPlaying = true;
                }
                if (anyWasPlaying)
                {
                    try { Native.SetProcessWorkingSetSize(Process.GetCurrentProcess().Handle, (IntPtr)(-1), (IntPtr)(-1)); } catch { }
                }
            }
            else
            {
                if (_front.Engine.IsPaused()) _front.Engine.Play();
                if (_back != null && _back.Engine != null && _swapState == SwapState.Idle && !_back.Engine.IsPaused())
                {
                    _back.Engine.Pause();
                }
                UpdateLoopTimerInterval();
            }
        }

        private static void ShutdownSlotEngine(EngineSlot slot)
        {
            if (slot == null) return;
            try
            {
                if (slot.Engine != null)
                {
                    slot.Engine.Pause();
                    slot.Engine.Shutdown();
                    Marshal.ReleaseComObject(slot.Engine);
                    slot.Engine = null;
                    slot.EngineEx = null;
                }
            }
            catch { }
            slot.Notify = null;
            slot.MetadataReady = false;
            slot.InitialFramePrimed = false;
            slot.ArmedAtZero = false;
            slot.SeekPending = false;
            slot.LoadFailed = false;
        }

        public void ShutdownMedia()
        {
            _swapState = SwapState.Idle;
            DisposeDirectDxva();
            RestoreDCompOpacity();
            _seamlessEnabled = false;
            try
            {
                if (_loopTimer != null)
                {
                    _loopTimer.Stop();
                    _loopTimer.Tick -= OnLoopTimerTick;
                    _loopTimer.Dispose();
                    _loopTimer = null;
                }
            }
            catch { }
            ShutdownSlotEngine(_front);
            ShutdownSlotEngine(_back);
            ReleaseDirectComposition();
            try { if (_dxgiMgr != null) { Marshal.ReleaseComObject(_dxgiMgr); _dxgiMgr = null; } } catch { }
            try { if (_d3dCtxPtr != IntPtr.Zero) { Marshal.Release(_d3dCtxPtr); _d3dCtxPtr = IntPtr.Zero; } } catch { }
            try { if (_d3dDevicePtr != IntPtr.Zero) { Marshal.Release(_d3dDevicePtr); _d3dDevicePtr = IntPtr.Zero; } } catch { }
        }

        public void Close()
        {
            ShutdownMedia();
            if (_surfaceForm != null)
            {
                try
                {
                    _surfaceForm.SurfaceResized -= OnSurfaceResized;
                    if (!_surfaceForm.IsDisposed)
                    {
                        _surfaceForm.Close();
                        _surfaceForm.Dispose();
                    }
                }
                catch { }
                _surfaceForm = null;
            }
        }

        public void Dispose()
        {
            if (_disposed) return;
            _disposed = true;
            Close();
        }
    }

    internal sealed class AppController : ApplicationContext
    {
        private const string RunKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
        private const string AppName = "LiteVideoWallpaper";
        private const double DriftThresholdSeconds = 0.35;
        private const double DriftCooldownSeconds = 5.0;

        private readonly string _configPath;
        private MultiScreenConfigSnapshot _config;
        private bool _pauseOnReaper = true;
        private bool _pauseOnMaximized = true;
        private int _loopCrossfadeMs = ConfigStore.DefaultLoopCrossfadeMs;
        private bool _singleEngineMode = false;
        private string _sourceVideoPath = "";
        private bool _userPaused = false;
        private bool _sessionLocked = false;
        private string _lastStatusText = "初始化中...";

        private List<MonitorInfoItem> _monitors = new List<MonitorInfoItem>();
        private readonly List<WallpaperPlayerForm> _players = new List<WallpaperPlayerForm>();
        private MultiScreenSettingsForm _settingsForm;

        private readonly NotifyIcon _tray;
        private readonly ToolStripMenuItem _miStatus;
        private readonly ToolStripMenuItem _miSettings;
        private readonly ToolStripMenuItem _miModeSync;
        private readonly ToolStripMenuItem _miModeIndep;
        private readonly ToolStripMenuItem _miPickDefault;
        private readonly ToolStripMenuItem _miResyncNow;
        private readonly ToolStripMenuItem _miPerScreenRoot;
        private readonly ToolStripMenuItem _miCrossfadeRoot;
        private readonly List<ToolStripMenuItem> _miCrossfadeItems = new List<ToolStripMenuItem>();
        private readonly ToolStripMenuItem _miPause;
        private readonly ToolStripMenuItem _miSingleEngine;
        private readonly ToolStripMenuItem _miPrimaryOnly;
        private readonly ToolStripMenuItem _miPauseReaper;
        private readonly ToolStripMenuItem _miPauseMax;
        private readonly ToolStripMenuItem _miAutostart;
        private readonly System.Windows.Forms.Timer _guardTimer;
        private readonly MessageWindow _msgWin;
        private readonly uint _myPid = (uint)Process.GetCurrentProcess().Id;
        private readonly StringBuilder _clsBuf = new StringBuilder(64);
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
            _miSettings = new ToolStripMenuItem("多屏壁纸设置...", null, (s, e) => OpenSettingsDialog());
            try
            {
                _miSettings.Font = new Font(_miSettings.Font, FontStyle.Bold);
            }
            catch { }

            _miModeSync = new ToolStripMenuItem("同步模式 (所有启用屏同步播放)", null, (s, e) => SwitchMode(WallpaperMode.Sync));
            _miModeIndep = new ToolStripMenuItem("分屏独立模式 (每屏自定义壁纸)", null, (s, e) => SwitchMode(WallpaperMode.Independent));
            _miPickDefault = new ToolStripMenuItem("更换同步/默认壁纸...", null, (s, e) => PickDefaultVideo());
            _miResyncNow = new ToolStripMenuItem("立即同步各屏进度", null, (s, e) => ResyncAllPlayers());
            _miPerScreenRoot = new ToolStripMenuItem("各屏幕快捷设置");
            _miPerScreenRoot.DropDownOpening += (s, e) => PopulatePerScreenSubmenu();

            _miCrossfadeRoot = new ToolStripMenuItem("循环首尾叠化");
            AddCrossfadeMenuOption("关闭 (无缝直切)", 0);
            AddCrossfadeMenuOption("快速 (0.5 秒)", 500);
            AddCrossfadeMenuOption("柔和 (1.0 秒)", 1000);
            AddCrossfadeMenuOption("自然 (1.5 秒 · 推荐)", 1500);
            AddCrossfadeMenuOption("舒缓 (2.0 秒)", 2000);
            AddCrossfadeMenuOption("极缓 (3.0 秒)", 3000);

            _miPause = new ToolStripMenuItem("暂停播放", null, (s, e) => ToggleUserPause());
            var miReload = new ToolStripMenuItem("重新挂载桌面壁纸", null, (s, e) => RebuildPlayers());

            _miSingleEngine = new ToolStripMenuItem("极限省电模式 (单引擎 · 自动烘焙当前渐变)", null, (s, e) => ToggleSingleEngineMode());

            _miPrimaryOnly = new ToolStripMenuItem("仅主显示器播放 (省电/跳过虚拟屏)", null, (s, e) =>
            {
                _config.PrimaryOnly = !_config.PrimaryOnly;
                SaveConfig();
                SyncMenuChecks();
                RebuildPlayers();
            });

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
                _miSettings,
                new ToolStripSeparator(),
                _miModeSync,
                _miModeIndep,
                _miPickDefault,
                _miResyncNow,
                _miPerScreenRoot,
                _miCrossfadeRoot,
                new ToolStripSeparator(),
                _miPause,
                miReload,
                new ToolStripSeparator(),
                _miSingleEngine,
                _miPrimaryOnly,
                _miPauseReaper,
                _miPauseMax,
                _miAutostart,
                new ToolStripSeparator(),
                miExit
            });

            SyncMenuChecks();

            _tray = new NotifyIcon
            {
                Icon = CreateTrayIcon(),
                Text = "LiteVideoWallpaper (低占用多屏硬件视频壁纸)",
                ContextMenuStrip = menu,
                Visible = true
            };
            _tray.DoubleClick += (s, e) => ToggleUserPause();

            _msgWin = new MessageWindow(this);
            _monitors = MonitorEnumerator.GetMonitors();
            EnsureMonitorConfigEntries(_monitors);

            if (!HasAnyValidVideoConfigured())
            {
                PickDefaultVideo();
            }
            RebuildPlayers();

            _guardTimer = new System.Windows.Forms.Timer { Interval = 1200 };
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

        private void AddCrossfadeMenuOption(string label, int ms)
        {
            int capturedMs = ms;
            var item = new ToolStripMenuItem(label, null, (s, e) => SetLoopCrossfadeMs(capturedMs));
            item.Tag = capturedMs;
            _miCrossfadeItems.Add(item);
            _miCrossfadeRoot.DropDownItems.Add(item);
        }

        private void SetLoopCrossfadeMs(int ms)
        {
            int newMs = ConfigStore.ClampLoopCrossfadeMs(ms);
            bool changed = (newMs != _loopCrossfadeMs);
            _loopCrossfadeMs = newMs;
            SaveConfig();
            SyncMenuChecks();

            if (_singleEngineMode && changed && !string.IsNullOrEmpty(_sourceVideoPath) && File.Exists(_sourceVideoPath))
            {
                string fadeDesc = _loopCrossfadeMs > 0
                    ? string.Format(System.Globalization.CultureInfo.InvariantCulture, "{0:0.#} 秒", _loopCrossfadeMs / 1000.0)
                    : "0 秒（无缝直切）";
                var dr = MessageBox.Show(
                    "当前处于「极限省电模式 (单引擎)」。\n\n是否按新的 " + fadeDesc + " 渐变时长重新烘焙壁纸并立即应用？",
                    "LiteVideoWallpaper",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question);
                if (dr == DialogResult.Yes)
                {
                    int monW, monH;
                    GetPrimaryMonitorSize(out monW, out monH);
                    bool cancelled;
                    string baked = EnsureBakedForSingleEngine(_sourceVideoPath, monW, monH, true, out cancelled);
                    if (!cancelled && !string.IsNullOrEmpty(baked))
                    {
                        _config.SyncVideoPath = baked;
                        SaveConfig();
                        RebuildPlayers();
                    }
                }
                return;
            }

            foreach (var p in _players)
            {
                p.SetLoopCrossfadeMs(_loopCrossfadeMs);
            }
        }

        private void GetPrimaryMonitorSize(out int w, out int h)
        {
            if (_monitors == null || _monitors.Count == 0) _monitors = MonitorEnumerator.GetMonitors();
            foreach (var m in _monitors)
            {
                if (m.IsPrimary && m.Bounds.Width > 0 && m.Bounds.Height > 0)
                {
                    w = m.Bounds.Width;
                    h = m.Bounds.Height;
                    return;
                }
            }
            if (_monitors != null && _monitors.Count > 0 && _monitors[0].Bounds.Width > 0)
            {
                w = _monitors[0].Bounds.Width;
                h = _monitors[0].Bounds.Height;
                return;
            }
            w = 1920;
            h = 1080;
        }

        private string EnsureBakedForSingleEngine(string rawPath, int monW, int monH, bool forceBakeEvenIfTagged, out bool cancelled)
        {
            cancelled = false;
            if (string.IsNullOrEmpty(rawPath) || !File.Exists(rawPath)) return rawPath;

            if (!forceBakeEvenIfTagged && VideoBaker.IsLikelyBakedPath(rawPath))
            {
                return rawPath;
            }

            string ff = VideoBaker.FindFfmpegPath();
            if (!forceBakeEvenIfTagged && !string.IsNullOrEmpty(ff))
            {
                VideoProbeInfo probe;
                string probeErr;
                if (VideoBaker.ProbeVideo(ff, rawPath, out probe, out probeErr) && probe != null && probe.IsAlreadyBaked)
                {
                    return rawPath;
                }
            }

            using (var dlg = new BakeProgressForm(rawPath, monW, monH, _loopCrossfadeMs))
            {
                dlg.ShowDialog();
                if (dlg.Succeeded && !string.IsNullOrEmpty(dlg.BakedOutputPath) && File.Exists(dlg.BakedOutputPath))
                {
                    return dlg.BakedOutputPath;
                }
                cancelled = true;
                if (!string.IsNullOrEmpty(dlg.ErrorMessage) && dlg.ErrorMessage.IndexOf("取消", StringComparison.Ordinal) < 0)
                {
                    MessageBox.Show(dlg.ErrorMessage, "LiteVideoWallpaper · 烘焙失败", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                }
                return rawPath;
            }
        }

        private void ToggleSingleEngineMode()
        {
            if (_singleEngineMode)
            {
                // Turn OFF single-engine mode -> return to dual-engine DComp mode
                _singleEngineMode = false;
                if (!string.IsNullOrEmpty(_sourceVideoPath) && File.Exists(_sourceVideoPath) && VideoBaker.IsLikelyBakedPath(_config.SyncVideoPath))
                {
                    // Keep current video or let user continue smoothly
                }
                SaveConfig();
                SyncMenuChecks();
                RebuildPlayers();
                return;
            }

            // Turn ON single-engine mode -> auto-bake any unbaked configured video using current _loopCrossfadeMs
            _monitors = MonitorEnumerator.GetMonitors();
            EnsureMonitorConfigEntries(_monitors);

            int primaryW, primaryH;
            GetPrimaryMonitorSize(out primaryW, out primaryH);

            bool cancelled;
            if (!string.IsNullOrEmpty(_config.SyncVideoPath) && File.Exists(_config.SyncVideoPath))
            {
                string origSync = _config.SyncVideoPath;
                if (!VideoBaker.IsLikelyBakedPath(origSync))
                {
                    string baked = EnsureBakedForSingleEngine(origSync, primaryW, primaryH, false, out cancelled);
                    if (cancelled) return;
                    if (!StringComparer.OrdinalIgnoreCase.Equals(baked, origSync))
                    {
                        _sourceVideoPath = origSync;
                        _config.SyncVideoPath = baked;
                    }
                }
            }

            if (_config.Mode == WallpaperMode.Independent)
            {
                foreach (var m in _monitors)
                {
                    MonitorConfigEntry entry = GetMonitorEntry(m.DeviceName);
                    if (!entry.Enabled || string.IsNullOrEmpty(entry.VideoPath) || !File.Exists(entry.VideoPath)) continue;
                    if (!VideoBaker.IsLikelyBakedPath(entry.VideoPath))
                    {
                        string bakedMon = EnsureBakedForSingleEngine(entry.VideoPath, m.Bounds.Width, m.Bounds.Height, false, out cancelled);
                        if (cancelled) return;
                        entry.VideoPath = bakedMon;
                    }
                }
            }

            _singleEngineMode = true;
            SaveConfig();
            SyncMenuChecks();
            RebuildPlayers();
        }

        private void LoadConfig()
        {
            bool existed;
            ConfigStore.Load(_configPath, out _config, out _pauseOnReaper, out _pauseOnMaximized, out _loopCrossfadeMs, out _singleEngineMode, out _sourceVideoPath, out existed);
            if (!existed)
            {
                SaveConfig();
            }
        }

        private void SaveConfig()
        {
            try
            {
                ConfigStore.Save(_configPath, _config, _pauseOnReaper, _pauseOnMaximized, _loopCrossfadeMs, _singleEngineMode, _sourceVideoPath);
            }
            catch { }
        }

        private void EnsureMonitorConfigEntries(IList<MonitorInfoItem> monitors)
        {
            if (monitors == null) return;
            foreach (var m in monitors)
            {
                if (m == null || string.IsNullOrEmpty(m.DeviceName)) continue;
                if (!_config.Monitors.ContainsKey(m.DeviceName))
                {
                    _config.Monitors[m.DeviceName] = new MonitorConfigEntry
                    {
                        DeviceName = m.DeviceName,
                        Enabled = true,
                        VideoPath = ""
                    };
                }
            }
        }

        private bool HasAnyValidVideoConfigured()
        {
            if (!string.IsNullOrEmpty(_config.SyncVideoPath) && File.Exists(_config.SyncVideoPath))
                return true;
            foreach (var kv in _config.Monitors)
            {
                if (kv.Value != null && !string.IsNullOrEmpty(kv.Value.VideoPath) && File.Exists(kv.Value.VideoPath))
                    return true;
            }
            return false;
        }

        private void SyncMenuChecks()
        {
            _miModeSync.Checked = (_config.Mode == WallpaperMode.Sync);
            _miModeIndep.Checked = (_config.Mode == WallpaperMode.Independent);
            _miSingleEngine.Checked = _singleEngineMode;
            _miCrossfadeRoot.Enabled = true;
            _miPrimaryOnly.Checked = _config.PrimaryOnly;
            _miResyncNow.Enabled = (_config.Mode == WallpaperMode.Sync);
            foreach (var item in _miCrossfadeItems)
            {
                int val = (item.Tag is int) ? (int)item.Tag : -1;
                item.Checked = (val == _loopCrossfadeMs);
            }
        }

        private void OpenSettingsDialog()
        {
            if (_settingsForm != null && !_settingsForm.IsDisposed)
            {
                if (_settingsForm.WindowState == FormWindowState.Minimized)
                    _settingsForm.WindowState = FormWindowState.Normal;
                _settingsForm.BringToFront();
                _settingsForm.Activate();
                return;
            }

            _monitors = MonitorEnumerator.GetMonitors();
            EnsureMonitorConfigEntries(_monitors);

            _settingsForm = new MultiScreenSettingsForm(
                _monitors,
                _config.Clone(),
                ApplySettingsFromDialog,
                ResyncAllPlayers,
                RefreshMonitorsForDialog);

            _settingsForm.FormClosed += (s, e) => { _settingsForm = null; };
            _settingsForm.Show();
            _settingsForm.BringToFront();
            _settingsForm.Activate();
        }

        private IList<MonitorInfoItem> RefreshMonitorsForDialog()
        {
            _monitors = MonitorEnumerator.GetMonitors();
            EnsureMonitorConfigEntries(_monitors);
            return _monitors;
        }

        private void ApplySettingsFromDialog(MultiScreenConfigSnapshot updated)
        {
            if (updated == null) return;
            _config = updated.Clone();
            EnsureMonitorConfigEntries(_monitors);

            if (_singleEngineMode)
            {
                int primaryW, primaryH;
                GetPrimaryMonitorSize(out primaryW, out primaryH);
                bool cancelled;
                if (!string.IsNullOrEmpty(_config.SyncVideoPath) && File.Exists(_config.SyncVideoPath) && !VideoBaker.IsLikelyBakedPath(_config.SyncVideoPath))
                {
                    string orig = _config.SyncVideoPath;
                    string baked = EnsureBakedForSingleEngine(orig, primaryW, primaryH, false, out cancelled);
                    if (!cancelled && !StringComparer.OrdinalIgnoreCase.Equals(baked, orig))
                    {
                        _sourceVideoPath = orig;
                        _config.SyncVideoPath = baked;
                    }
                }
                if (_config.Mode == WallpaperMode.Independent)
                {
                    foreach (var m in _monitors)
                    {
                        MonitorConfigEntry entry = GetMonitorEntry(m.DeviceName);
                        if (!entry.Enabled || string.IsNullOrEmpty(entry.VideoPath) || !File.Exists(entry.VideoPath)) continue;
                        if (!VideoBaker.IsLikelyBakedPath(entry.VideoPath))
                        {
                            string bakedMon = EnsureBakedForSingleEngine(entry.VideoPath, m.Bounds.Width, m.Bounds.Height, false, out cancelled);
                            if (!cancelled) entry.VideoPath = bakedMon;
                        }
                    }
                }
            }

            SaveConfig();
            SyncMenuChecks();
            RebuildPlayers();
        }

        private void SwitchMode(WallpaperMode mode)
        {
            _config.Mode = mode;
            // Automatically clear primary_only when user explicitly chooses multi-screen sync/independent mode
            _config.PrimaryOnly = false;
            SaveConfig();
            SyncMenuChecks();
            RebuildPlayers();
        }

        private void PopulatePerScreenSubmenu()
        {
            _miPerScreenRoot.DropDownItems.Clear();
            _monitors = MonitorEnumerator.GetMonitors();
            EnsureMonitorConfigEntries(_monitors);

            if (_monitors.Count == 0)
            {
                _miPerScreenRoot.DropDownItems.Add(new ToolStripMenuItem("未检测到显示器") { Enabled = false });
                return;
            }

            foreach (var mon in _monitors)
            {
                MonitorInfoItem m = mon;
                MonitorConfigEntry entry = GetMonitorEntry(m.DeviceName);
                bool effectiveEnabled = entry.Enabled && (!_config.PrimaryOnly || m.IsPrimary);

                string header = string.Format("{0} [{1}]", m.DisplayLabel, effectiveEnabled ? "已启用" : "已关闭");
                var monMenu = new ToolStripMenuItem(header);

                string effectiveVideo = ResolveVideoPathForMonitor(m.DeviceName);
                string vidLabel;
                if (_config.Mode == WallpaperMode.Independent && !string.IsNullOrEmpty(entry.VideoPath))
                {
                    vidLabel = "独立壁纸: " + Path.GetFileName(entry.VideoPath);
                }
                else if (!string.IsNullOrEmpty(effectiveVideo))
                {
                    vidLabel = "跟随默认: " + Path.GetFileName(effectiveVideo);
                }
                else
                {
                    vidLabel = "当前未选择视频";
                }
                monMenu.DropDownItems.Add(new ToolStripMenuItem(vidLabel) { Enabled = false });
                if (!string.IsNullOrEmpty(m.FriendlyName))
                {
                    monMenu.DropDownItems.Add(new ToolStripMenuItem("设备: " + m.FriendlyName) { Enabled = false });
                }
                monMenu.DropDownItems.Add(new ToolStripSeparator());

                var miEnable = new ToolStripMenuItem("启用此屏幕动态壁纸", null, (s, e) =>
                {
                    MonitorConfigEntry cur = GetMonitorEntry(m.DeviceName);
                    bool nextEnabled = !(cur.Enabled && (!_config.PrimaryOnly || m.IsPrimary));
                    cur.Enabled = nextEnabled;
                    if (nextEnabled && !m.IsPrimary)
                    {
                        _config.PrimaryOnly = false;
                    }
                    SaveConfig();
                    SyncMenuChecks();
                    RebuildPlayers();
                }) { Checked = effectiveEnabled };

                var miPick = new ToolStripMenuItem("选择此屏幕独立视频...", null, (s, e) =>
                {
                    string picked = ShowVideoOpenDialog("为 " + m.DisplayLabel + " 选择动态壁纸视频");
                    if (!string.IsNullOrEmpty(picked))
                    {
                        string finalPath = picked;
                        if (_singleEngineMode && !VideoBaker.IsLikelyBakedPath(picked))
                        {
                            bool cancelled;
                            string baked = EnsureBakedForSingleEngine(picked, m.Bounds.Width, m.Bounds.Height, false, out cancelled);
                            if (cancelled) return;
                            finalPath = baked;
                        }
                        MonitorConfigEntry cur = GetMonitorEntry(m.DeviceName);
                        cur.VideoPath = finalPath;
                        cur.Enabled = true;
                        _config.Mode = WallpaperMode.Independent;
                        if (!m.IsPrimary) _config.PrimaryOnly = false;
                        SaveConfig();
                        SyncMenuChecks();
                        RebuildPlayers();
                    }
                });

                var miFollowDefault = new ToolStripMenuItem("跟随同步/默认壁纸", null, (s, e) =>
                {
                    MonitorConfigEntry cur = GetMonitorEntry(m.DeviceName);
                    cur.VideoPath = "";
                    SaveConfig();
                    RebuildPlayers();
                }) { Enabled = !string.IsNullOrEmpty(entry.VideoPath) };

                monMenu.DropDownItems.Add(miEnable);
                monMenu.DropDownItems.Add(miPick);
                monMenu.DropDownItems.Add(miFollowDefault);

                _miPerScreenRoot.DropDownItems.Add(monMenu);
            }
        }

        private MonitorConfigEntry GetMonitorEntry(string deviceName)
        {
            MonitorConfigEntry entry;
            if (!_config.Monitors.TryGetValue(deviceName, out entry) || entry == null)
            {
                entry = new MonitorConfigEntry
                {
                    DeviceName = deviceName,
                    Enabled = true,
                    VideoPath = ""
                };
                _config.Monitors[deviceName] = entry;
            }
            return entry;
        }

        private string ResolveVideoPathForMonitor(string deviceName)
        {
            if (_config.Mode == WallpaperMode.Independent)
            {
                MonitorConfigEntry entry;
                if (_config.Monitors.TryGetValue(deviceName, out entry) && entry != null && !string.IsNullOrEmpty(entry.VideoPath))
                {
                    return entry.VideoPath;
                }
            }
            return _config.SyncVideoPath ?? "";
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
            if (!_userPaused && _config.Mode == WallpaperMode.Sync)
            {
                ResyncAllPlayers();
            }
            EvaluateAutoPause();
        }

        private static string ShowVideoOpenDialog(string title)
        {
            using (var dlg = new OpenFileDialog
            {
                Title = title,
                Filter = "视频文件 (*.mp4;*.mkv;*.mov;*.webm;*.wmv)|*.mp4;*.mkv;*.mov;*.webm;*.wmv|所有文件 (*.*)|*.*"
            })
            {
                if (dlg.ShowDialog() == DialogResult.OK)
                {
                    return dlg.FileName;
                }
            }
            return null;
        }

        private void PickDefaultVideo()
        {
            string picked = ShowVideoOpenDialog("选择同步/默认动态壁纸视频文件");
            if (string.IsNullOrEmpty(picked)) return;

            string finalPath = picked;
            if (!VideoBaker.IsLikelyBakedPath(picked))
            {
                _sourceVideoPath = picked;
                if (_singleEngineMode)
                {
                    int monW, monH;
                    GetPrimaryMonitorSize(out monW, out monH);
                    bool cancelled;
                    string baked = EnsureBakedForSingleEngine(picked, monW, monH, false, out cancelled);
                    if (cancelled) return;
                    finalPath = baked;
                }
            }

            _config.SyncVideoPath = finalPath;
            SaveConfig();

            if (_players.Count == 0)
            {
                RebuildPlayers();
                return;
            }

            bool anyReloaded = false;
            foreach (var p in _players)
            {
                string expected = ResolveVideoPathForMonitor(p.DeviceName);
                if (!StringComparer.OrdinalIgnoreCase.Equals(p.VideoPath, expected) || _config.Mode == WallpaperMode.Sync)
                {
                    p.LoadVideo(expected);
                    anyReloaded = true;
                }
            }
            if (anyReloaded && _config.Mode == WallpaperMode.Sync)
            {
                ResyncAllPlayers();
            }
            EvaluateAutoPause();
        }

        private void OnSessionLockChanged(bool locked)
        {
            _sessionLocked = locked;
            EvaluateAutoPause();
            if (!locked && _config.Mode == WallpaperMode.Sync)
            {
                ResyncAllPlayers();
            }
        }

        public void ResyncAllPlayers()
        {
            if (_players.Count <= 1) return;

            WallpaperPlayerForm refPlayer = FindReferencePlayer(null);
            if (refPlayer == null) return;

            double targetTime = refPlayer.CurrentTime;
            if (double.IsNaN(targetTime) || double.IsInfinity(targetTime) || targetTime < 0)
                targetTime = 0.0;

            DateTime now = DateTime.UtcNow;
            foreach (var p in _players)
            {
                if (p == refPlayer || !p.IsMetadataReady) continue;
                if (_config.Mode == WallpaperMode.Sync ||
                    StringComparer.OrdinalIgnoreCase.Equals(p.VideoPath, refPlayer.VideoPath))
                {
                    p.SeekTo(targetTime);
                    p.LastDriftSyncUtc = now;
                }
            }
        }

        private WallpaperPlayerForm FindReferencePlayer(WallpaperPlayerForm exclude)
        {
            WallpaperPlayerForm fallbackActive = null;
            WallpaperPlayerForm fallbackReady = null;

            foreach (var p in _players)
            {
                if (p == exclude || !p.IsMetadataReady) continue;
                if (p.IsActivelyPlaying)
                {
                    if (p.IsPrimaryMonitor) return p;
                    if (fallbackActive == null) fallbackActive = p;
                }
                else
                {
                    if (fallbackReady == null || p.IsPrimaryMonitor) fallbackReady = p;
                }
            }
            return fallbackActive ?? fallbackReady;
        }

        private void OnPlayerMetadataReady(WallpaperPlayerForm readyPlayer)
        {
            if (readyPlayer == null || _config.Mode != WallpaperMode.Sync) return;

            WallpaperPlayerForm sibling = FindActiveSibling(readyPlayer);
            if (sibling != null)
            {
                double t = sibling.CurrentTime;
                if (!double.IsNaN(t) && !double.IsInfinity(t) && t >= 0)
                {
                    readyPlayer.SeekTo(t);
                    readyPlayer.LastDriftSyncUtc = DateTime.UtcNow;
                }
            }
        }

        private WallpaperPlayerForm FindActiveSibling(WallpaperPlayerForm target)
        {
            WallpaperPlayerForm fallback = null;
            foreach (var p in _players)
            {
                if (p == target || !p.IsActivelyPlaying) continue;
                if (!StringComparer.OrdinalIgnoreCase.Equals(p.VideoPath, target.VideoPath)) continue;
                if (p.IsPrimaryMonitor) return p;
                if (fallback == null) fallback = p;
            }
            return fallback;
        }

        private static bool IsNearLoopBoundary(double time, double duration, double margin)
        {
            if (double.IsNaN(time) || double.IsInfinity(time)) return true;
            if (time < margin) return true;
            if (duration > 0.1 && !double.IsNaN(duration) && !double.IsInfinity(duration))
            {
                if (duration - time < margin) return true;
            }
            return false;
        }

        private static double ComputeCircularDrift(double t1, double t2, double duration)
        {
            if (double.IsNaN(t1) || double.IsNaN(t2) || double.IsInfinity(t1) || double.IsInfinity(t2))
                return 0.0;
            double diff = Math.Abs(t1 - t2);
            if (duration > 0.5 && !double.IsNaN(duration) && !double.IsInfinity(duration))
            {
                double wrapDiff = Math.Abs(duration - diff);
                if (wrapDiff < diff) diff = wrapDiff;
            }
            return diff;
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
                try
                {
                    p.MetadataReady -= OnPlayerMetadataReady;
                    p.ShutdownMedia();
                    p.Close();
                    p.Dispose();
                }
                catch { }
            }
            _players.Clear();

            IntPtr progman, defView, workerW;
            bool isWin11Raised;
            ResolveDesktopHandles(out progman, out defView, out workerW, out isWin11Raised);

            // Restore static wallpaper on any monitor that was disabled or moved
            if (progman != IntPtr.Zero) Native.InvalidateRect(progman, IntPtr.Zero, true);
            if (!isWin11Raised && workerW != IntPtr.Zero) Native.InvalidateRect(workerW, IntPtr.Zero, true);

            _monitors = MonitorEnumerator.GetMonitors();
            EnsureMonitorConfigEntries(_monitors);
            if (_monitors.Count == 0)
            {
                EvaluateAutoPause();
                return;
            }

            int virtLeft = int.MaxValue, virtTop = int.MaxValue;
            foreach (var m in _monitors)
            {
                if (m.Bounds.Left < virtLeft) virtLeft = m.Bounds.Left;
                if (m.Bounds.Top < virtTop) virtTop = m.Bounds.Top;
            }

            var targetMonitors = new List<MonitorInfoItem>();
            foreach (var m in _monitors)
            {
                if (_config.PrimaryOnly && !m.IsPrimary) continue;
                MonitorConfigEntry entry = GetMonitorEntry(m.DeviceName);
                if (!entry.Enabled) continue;
                string vid = ResolveVideoPathForMonitor(m.DeviceName);
                if (string.IsNullOrEmpty(vid) || !File.Exists(vid)) continue;
                targetMonitors.Add(m);
            }

            foreach (var m in targetMonitors)
            {
                string vid = ResolveVideoPathForMonitor(m.DeviceName);
                var form = new WallpaperPlayerForm(m.Bounds, m.DeviceName, m.IsPrimary, vid, true);
                form.SetSingleEngineMode(_singleEngineMode);
                form.SetLoopCrossfadeMs(_loopCrossfadeMs);
                form.MetadataReady += OnPlayerMetadataReady;
                if (!form.InitAndAttach(progman, defView, workerW, isWin11Raised, virtLeft, virtTop))
                {
                    try
                    {
                        form.MetadataReady -= OnPlayerMetadataReady;
                        form.ShutdownMedia();
                        form.Close();
                        form.Dispose();
                    }
                    catch { }
                    continue;
                }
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

            DateTime now = DateTime.UtcNow;
            bool globalPause = _sessionLocked || reaperRunning;
            int occludedCount = 0;
            if (globalPause)
            {
                foreach (var p in _players) p.SetAutoPaused(true);
            }
            else if (!_userPaused && _pauseOnMaximized && _players.Count > 0)
            {
                bool[] occluded = GetOccludedMonitors();
                for (int i = 0; i < _players.Count; i++)
                {
                    bool occ = (i < occluded.Length) && occluded[i];
                    if (occ) occludedCount++;
                    bool wasAutoPaused = _players[i].IsAutoPaused;
                    _players[i].SetAutoPaused(occ);

                    // When a monitor un-occludes in Sync mode, immediately align it to an active sibling
                    if (wasAutoPaused && !occ && !_userPaused && _config.Mode == WallpaperMode.Sync && _players[i].IsMetadataReady)
                    {
                        WallpaperPlayerForm sibling = FindActiveSibling(_players[i]);
                        if (sibling != null)
                        {
                            _players[i].SeekTo(sibling.CurrentTime);
                            _players[i].LastDriftSyncUtc = now;
                        }
                    }
                }
            }
            else
            {
                foreach (var p in _players) p.SetAutoPaused(false);
            }

            // Mild drift calibration in Sync mode across actively playing monitors
            if (!globalPause && !_userPaused && _config.Mode == WallpaperMode.Sync && _players.Count > 1)
            {
                double boundaryGuard = Math.Max(1.0, (_loopCrossfadeMs / 1000.0) + 0.9);
                WallpaperPlayerForm refPlayer = FindReferencePlayer(null);
                if (refPlayer != null && refPlayer.IsActivelyPlaying)
                {
                    double refTime = refPlayer.CurrentTime;
                    double refDur = refPlayer.Duration;
                    if (!IsNearLoopBoundary(refTime, refDur, boundaryGuard))
                    {
                        foreach (var p in _players)
                        {
                            if (p == refPlayer || !p.IsActivelyPlaying) continue;
                            if (!StringComparer.OrdinalIgnoreCase.Equals(p.VideoPath, refPlayer.VideoPath)) continue;
                            if ((now - p.LastDriftSyncUtc).TotalSeconds < DriftCooldownSeconds) continue;

                            double pTime = p.CurrentTime;
                            double pDur = p.Duration;
                            if (IsNearLoopBoundary(pTime, pDur > 0.1 ? pDur : refDur, boundaryGuard)) continue;

                            double drift = ComputeCircularDrift(pTime, refTime, refDur);
                            if (drift > DriftThresholdSeconds)
                            {
                                p.SeekTo(refTime);
                                p.LastDriftSyncUtc = now;
                            }
                        }
                    }
                }
            }

            int totalMonitors = _monitors != null ? _monitors.Count : _players.Count;
            int activePlaying = 0;
            foreach (var p in _players)
            {
                if (!p.IsAutoPaused && !_userPaused) activePlaying++;
            }
            bool allOccluded = (_players.Count > 0 && occludedCount == _players.Count);
            string modeLabel = (_config.Mode == WallpaperMode.Independent) ? "分屏独立" : "同步模式";

            string status;
            if (_players.Count == 0)
            {
                status = HasAnyValidVideoConfigured()
                    ? string.Format("状态: 未启用任何屏幕 (0/{0} 屏)", totalMonitors)
                    : "状态: 未选择视频文件";
            }
            else if (_userPaused) status = "状态: 已手动暂停 (0% GPU)";
            else if (_sessionLocked) status = "状态: 锁屏已暂停 (0% GPU)";
            else if (reaperRunning) status = "状态: REAPER 录音保护暂停 (0% GPU)";
            else if (allOccluded) status = "状态: 窗口最大化自动暂停 (0% GPU)";
            else status = string.Format("状态: 播放中 ({0}/{1} 屏 · {2})", activePlaying, Math.Max(totalMonitors, _players.Count), modeLabel);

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
            var cls = _clsBuf;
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
                    if (IsMonitorOccludedByWindow(_players[i].MonitorRect, r, isMax))
                    {
                        occluded[i] = true;
                        remaining--;
                    }
                }
                return remaining > 0;
            }, IntPtr.Zero);

            return occluded;
        }

        internal static bool IsMonitorOccludedByWindow(Native.RECT m, Native.RECT r, bool isMaximized)
        {
            int cx = (r.Left + r.Right) / 2;
            int cy = (r.Top + r.Bottom) / 2;
            bool centerOnMon = (cx >= m.Left && cx < m.Right && cy >= m.Top && cy < m.Bottom);
            bool coversMon = (r.Left <= m.Left + 8
                && r.Top <= m.Top + 8
                && r.Right >= m.Right - 8
                && r.Bottom >= m.Bottom - 56
                && r.Width >= m.Width - 8
                && r.Height >= m.Height - 56);
            return (isMaximized && centerOnMon) || coversMon;
        }

        private void ExitApp()
        {
            _guardTimer.Stop();
            if (_settingsForm != null && !_settingsForm.IsDisposed)
            {
                try { _settingsForm.Close(); _settingsForm.Dispose(); } catch { }
                _settingsForm = null;
            }
            _tray.Visible = false;
            _tray.Dispose();
            _msgWin.Dispose();
            foreach (var p in _players)
            {
                try
                {
                    p.MetadataReady -= OnPlayerMetadataReady;
                    p.ShutdownMedia();
                    p.Close();
                    p.Dispose();
                }
                catch { }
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
                if (args.Length > 0 && args[0] == "--selftest-bake")
                {
                    int fadeMs = 3000;
                    if (args.Length > 2) int.TryParse(args[2], out fadeMs);
                    return RunSelfTestBake(args.Length > 1 ? args[1] : "", fadeMs);
                }
                if (args.Length > 0 && args[0] == "--selftest-single")
                {
                    return RunSelfTest(args.Length > 1 ? args[1] : "", true);
                }
                if (args.Length > 0 && args[0] == "--selftest")
                {
                    return RunSelfTest(args.Length > 1 ? args[1] : "", false);
                }
                if (args.Length > 0 && args[0] == "--selftest-multi")
                {
                    string v1 = args.Length > 1 ? args[1] : "";
                    string v2 = args.Length > 2 ? args[2] : "";
                    return RunSelfTestMulti(v1, v2);
                }
                if (args.Length > 0 && args[0] == "--selftest-loop")
                {
                    return RunSelfTestLoop(args.Length > 1 ? args[1] : "");
                }
                if (args.Length > 0 && args[0] == "--selftest-dxva")
                {
                    return RunSelfTestDxva(args.Length > 1 ? args[1] : "");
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

        private static int RunSelfTest(string videoPath, bool singleEngine)
        {
            if (string.IsNullOrEmpty(videoPath) || !File.Exists(videoPath))
            {
                Console.Error.WriteLine("Usage: LiteVideoWallpaper.exe --selftest <path-to-video.mp4>");
                return 1;
            }
            var rect = new Native.RECT { Left = 0, Top = 0, Right = singleEngine ? 2880 : 640, Bottom = singleEngine ? 1800 : 360 };
            var f = new WallpaperPlayerForm(rect, videoPath, false);
            f.SetSingleEngineMode(singleEngine);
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

        private static int RunSelfTestDxva(string videoPath)
        {
            if (string.IsNullOrEmpty(videoPath) || !File.Exists(videoPath))
            {
                Console.Error.WriteLine("Usage: LiteVideoWallpaper.exe --selftest-dxva <path-to-video.mp4>");
                return 1;
            }
            var rect = new Native.RECT { Left = 0, Top = 0, Right = 2880, Bottom = 1800 };
            var f = new WallpaperPlayerForm(rect, videoPath, false);
            f.SetSingleEngineMode(true);
            if (!f.InitAndAttach(IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, false, 0, 0))
            {
                Console.Error.WriteLine("SELFTEST-DXVA FAIL Init: " + (f.LastError ?? ""));
                try { f.ShutdownMedia(); f.Close(); f.Dispose(); } catch { }
                return 1;
            }

            var proc = Process.GetCurrentProcess();
            var sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < 2000) { Application.DoEvents(); Thread.Sleep(20); }
            try { Native.SetProcessWorkingSetSize(proc.Handle, (IntPtr)(-1), (IntPtr)(-1)); } catch { }
            PumpMs(200);

            double cpu0 = proc.TotalProcessorTime.TotalMilliseconds;
            long frames0 = f.DirectDxvaEngine != null ? f.DirectDxvaEngine.PresentedFrameCount : 0;
            double t0 = f.CurrentTime;
            PumpMs(3000);
            double cpuPlay = proc.TotalProcessorTime.TotalMilliseconds - cpu0;
            long frames1 = f.DirectDxvaEngine != null ? f.DirectDxvaEngine.PresentedFrameCount : 0;
            double t1 = f.CurrentTime;
            proc.Refresh();
            long wsPlay = proc.WorkingSet64;
            long privPlay = proc.PrivateMemorySize64;
            int threads = proc.Threads.Count;
            int handles = proc.HandleCount;

            f.SetUserPaused(true);
            PumpMs(200);
            double cpuP0 = proc.TotalProcessorTime.TotalMilliseconds;
            PumpMs(2000);
            double cpuPause = proc.TotalProcessorTime.TotalMilliseconds - cpuP0;
            bool pausedOk = f.IsEnginePaused;

            bool dxvaActive = f.IsDirectDxvaActive;
            int underruns = f.DirectDxvaEngine != null ? f.DirectDxvaEngine.RingUnderrunCount : -1;
            bool ok = dxvaActive && (frames1 - frames0 >= 60) && pausedOk && underruns == 0;
            string report = string.Format(
                "SELFTEST-DXVA {0} | Active={1} Video={2}x{3} Dur={4:F2}s | Frames={5}->{6} (d={7}) Time={8:F2}->{9:F2}s Underruns={10} | PlayCPU={11:F1}ms/3s ({12:F2}% 1-core) | WS={13:F1}MB Priv={14:F1}MB Thr={15} Hnd={16} | Paused={17} PauseCPU={18:F1}ms/2s | Err='{19}'",
                ok ? "OK" : "FAIL", dxvaActive, f.VideoWidth, f.VideoHeight, f.Duration,
                frames0, frames1, frames1 - frames0, t0, t1, underruns,
                cpuPlay, cpuPlay / 30.0, wsPlay / 1048576.0, privPlay / 1048576.0, threads, handles,
                pausedOk, cpuPause, (f.DirectDxvaEngine != null && !string.IsNullOrEmpty(f.DirectDxvaEngine.LastError)) ? f.DirectDxvaEngine.LastError : (f.LastError ?? ""));
            File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "selftest_dxva_result.txt"), report, Encoding.UTF8);
            Console.WriteLine(report);

            f.ShutdownMedia();
            f.Close();
            f.Dispose();
            return ok ? 0 : 7;
        }

        private static void PumpMs(int ms)
        {
            var sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < ms)
            {
                Application.DoEvents();
                Thread.Sleep(20);
            }
        }

        private static int RunSelfTestMulti(string video1, string video2)
        {
            if (string.IsNullOrEmpty(video1) || !File.Exists(video1))
            {
                Console.Error.WriteLine("Usage: LiteVideoWallpaper.exe --selftest-multi <video1> [video2]");
                return 1;
            }
            string secondVideo = (!string.IsNullOrEmpty(video2) && File.Exists(video2)) ? video2 : video1;

            // 1. Verify monitor enumeration & negative-coordinate multi-screen occlusion logic
            var detectedMonitors = MonitorEnumerator.GetMonitors();
            bool monitorEnumOk = detectedMonitors.Count > 0;

            var leftMon = new Native.RECT { Left = -3840, Top = 0, Right = 0, Bottom = 2160 };
            var centerMon = new Native.RECT { Left = 0, Top = 0, Right = 3840, Bottom = 2160 };
            var rightMon = new Native.RECT { Left = 3840, Top = 0, Right = 7680, Bottom = 2160 };
            var leftFullWin = new Native.RECT { Left = -3840, Top = 0, Right = 0, Bottom = 2160 };
            var spanLeftCenterWin = new Native.RECT { Left = -3840, Top = 0, Right = 3840, Bottom = 2160 };
            bool occlusionLogicOk = AppController.IsMonitorOccludedByWindow(leftMon, leftFullWin, false)
                && !AppController.IsMonitorOccludedByWindow(centerMon, leftFullWin, false)
                && !AppController.IsMonitorOccludedByWindow(rightMon, leftFullWin, false)
                && AppController.IsMonitorOccludedByWindow(leftMon, spanLeftCenterWin, false)
                && AppController.IsMonitorOccludedByWindow(centerMon, spanLeftCenterWin, false)
                && !AppController.IsMonitorOccludedByWindow(rightMon, spanLeftCenterWin, false);

            // 2. Verify config persistence round-trip on temp file
            string tempCfg = Path.Combine(Path.GetTempPath(), "LiteVideoWallpaper_cfgtest_" + Guid.NewGuid().ToString("N") + ".txt");
            bool configRoundTripOk = false;
            try
            {
                var orig = new MultiScreenConfigSnapshot
                {
                    Mode = WallpaperMode.Independent,
                    PrimaryOnly = false,
                    SyncVideoPath = video1
                };
                orig.Monitors[@"\\.\DISPLAY1"] = new MonitorConfigEntry { DeviceName = @"\\.\DISPLAY1", Enabled = true, VideoPath = "" };
                orig.Monitors[@"\\.\DISPLAY2"] = new MonitorConfigEntry { DeviceName = @"\\.\DISPLAY2", Enabled = false, VideoPath = secondVideo };

                ConfigStore.Save(tempCfg, orig, true, false, 2000);

                MultiScreenConfigSnapshot loaded;
                bool rReaper, rMax, existed;
                int rCrossfadeMs;
                ConfigStore.Load(tempCfg, out loaded, out rReaper, out rMax, out rCrossfadeMs, out existed);

                MonitorConfigEntry m1, m2;
                configRoundTripOk = existed
                    && loaded.Mode == WallpaperMode.Independent
                    && !loaded.PrimaryOnly
                    && StringComparer.OrdinalIgnoreCase.Equals(loaded.SyncVideoPath, video1)
                    && rReaper
                    && !rMax
                    && rCrossfadeMs == 2000
                    && loaded.Monitors.TryGetValue(@"\\.\DISPLAY1", out m1) && m1.Enabled && string.IsNullOrEmpty(m1.VideoPath)
                    && loaded.Monitors.TryGetValue(@"\\.\DISPLAY2", out m2) && !m2.Enabled && StringComparer.OrdinalIgnoreCase.Equals(m2.VideoPath, secondVideo);
            }
            finally
            {
                try { if (File.Exists(tempCfg)) File.Delete(tempCfg); } catch { }
            }

            // 3. Dual-player concurrent decoding, sync time alignment & independent video switch
            var r1 = new Native.RECT { Left = 40, Top = 40, Right = 520, Bottom = 310 };
            var r2 = new Native.RECT { Left = 540, Top = 40, Right = 1020, Bottom = 310 };
            var p1 = new WallpaperPlayerForm(r1, @"\\.\DISPLAY1", true, video1, false);
            var p2 = new WallpaperPlayerForm(r2, @"\\.\DISPLAY2", false, video1, false);

            int readyCount = 0;
            p1.MetadataReady += (sender) => { readyCount++; };
            p2.MetadataReady += (sender) => { readyCount++; };

            bool initOk = p1.InitAndAttach(IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, false, 0, 0)
                       && p2.InitAndAttach(IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, false, 0, 0);
            if (!initOk)
            {
                string err = "SELFTEST-MULTI FAIL Init: p1='" + (p1.LastError ?? "") + "' p2='" + (p2.LastError ?? "") + "'";
                Console.Error.WriteLine(err);
                try { p1.ShutdownMedia(); p1.Close(); p1.Dispose(); } catch { }
                try { p2.ShutdownMedia(); p2.Close(); p2.Dispose(); } catch { }
                return 1;
            }

            var swWait = Stopwatch.StartNew();
            while (swWait.ElapsedMilliseconds < 4000 && !(p1.IsMetadataReady && p2.IsMetadataReady))
            {
                Application.DoEvents();
                Thread.Sleep(25);
            }

            double p1Start = p1.CurrentTime;
            double p2Start = p2.CurrentTime;
            PumpMs(1200);
            double p1After = p1.CurrentTime;
            double p2After = p2.CurrentTime;
            bool dualPlayOk = p1.IsMetadataReady && p2.IsMetadataReady && (p1After > p1Start) && (p2After > p2Start);

            // Deliberately desync p2, then align p2 to p1
            double dur = p1.Duration;
            double seekTarget = (dur > 3.0 && !double.IsNaN(dur) && !double.IsInfinity(dur)) ? Math.Min(2.5, dur * 0.4) : 1.0;
            p1.SeekTo(seekTarget);
            p2.SeekTo(0.0);
            PumpMs(300);
            double refTime = p1.CurrentTime;
            p2.SeekTo(refTime);
            PumpMs(450);

            double driftAfterSync = Math.Abs(p1.CurrentTime - p2.CurrentTime);
            if (dur > 0.5 && !double.IsNaN(dur) && !double.IsInfinity(dur))
            {
                double wrap = Math.Abs(dur - driftAfterSync);
                if (wrap < driftAfterSync) driftAfterSync = wrap;
            }
            bool syncAlignOk = driftAfterSync <= 0.5;

            // Independent video switch on p2
            bool p2SwitchedReady = false;
            p2.MetadataReady += (sender) => { p2SwitchedReady = true; };
            p2.LoadVideo(secondVideo);
            var swSwitch = Stopwatch.StartNew();
            while (swSwitch.ElapsedMilliseconds < 3500 && !p2SwitchedReady)
            {
                Application.DoEvents();
                Thread.Sleep(25);
            }
            double p2SwitchT0 = p2.CurrentTime;
            PumpMs(800);
            double p2SwitchT1 = p2.CurrentTime;
            bool indepSwitchOk = p2SwitchedReady && p2.IsMetadataReady && (p2SwitchT1 >= p2SwitchT0);

            bool allOk = monitorEnumOk && occlusionLogicOk && configRoundTripOk && dualPlayOk && syncAlignOk && indepSwitchOk;
            string report = string.Format(
                "SELFTEST-MULTI {0} | Monitors={1} Occlusion={2} ConfigRT={3} | DualPlay={4} (p1:{5:F2}->{6:F2}s p2:{7:F2}->{8:F2}s ReadyEvents={9}) | SyncAlign={10} (drift={11:F3}s) | IndepSwitch={12} (p2:{13:F2}->{14:F2}s) | Err1='{15}' Err2='{16}'",
                allOk ? "OK" : "FAIL",
                detectedMonitors.Count, occlusionLogicOk, configRoundTripOk,
                dualPlayOk, p1Start, p1After, p2Start, p2After, readyCount,
                syncAlignOk, driftAfterSync,
                indepSwitchOk, p2SwitchT0, p2SwitchT1,
                p1.LastError ?? "", p2.LastError ?? "");

            File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "selftest_multi_result.txt"), report, Encoding.UTF8);
            Console.WriteLine(report);

            p1.ShutdownMedia(); p1.Close(); p1.Dispose();
            p2.ShutdownMedia(); p2.Close(); p2.Dispose();

            return allOk ? 0 : 4;
        }

        private static int RunSelfTestLoop(string videoPath)
        {
            if (string.IsNullOrEmpty(videoPath) || !File.Exists(videoPath))
            {
                Console.Error.WriteLine("Usage: LiteVideoWallpaper.exe --selftest-loop <path-to-video.mp4>");
                return 1;
            }

            var rect = new Native.RECT { Left = 40, Top = 40, Right = 680, Bottom = 400 };
            var f = new WallpaperPlayerForm(rect, videoPath, false);
            f.SetLoopCrossfadeMs(400);
            if (!f.InitAndAttach(IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, false, 0, 0))
            {
                Console.Error.WriteLine("SELFTEST-LOOP FAIL Init: " + (f.LastError ?? ""));
                try { f.ShutdownMedia(); f.Close(); f.Dispose(); } catch { }
                return 1;
            }

            var swInit = Stopwatch.StartNew();
            while (swInit.ElapsedMilliseconds < 4000 && !(f.IsMetadataReady && f.IsBackArmed))
            {
                Application.DoEvents();
                Thread.Sleep(15);
            }

            double dur = f.Duration;
            bool metaOk = f.IsMetadataReady && f.IsDCompMode && f.IsSeamlessLoopEnabled && !double.IsNaN(dur) && !double.IsInfinity(dur) && dur >= 1.5;

            var cycleSummaries = new List<string>();
            bool continuityOk = metaOk;

            if (metaOk)
            {
                for (int cycle = 1; cycle <= 2; cycle++)
                {
                    var swArm = Stopwatch.StartNew();
                    while (swArm.ElapsedMilliseconds < 1500 && !f.IsBackArmed)
                    {
                        Application.DoEvents();
                        Thread.Sleep(10);
                    }

                    double target = Math.Max(0.0, dur - 1.25);
                    f.SeekTo(target);

                    var swSwap = Stopwatch.StartNew();
                    while (swSwap.ElapsedMilliseconds < 4500 && f.SeamlessSwapCount < cycle)
                    {
                        Application.DoEvents();
                        Thread.Sleep(5);
                    }

                    bool swapped = f.SeamlessSwapCount >= cycle;
                    double t0 = f.CurrentTime;
                    var swCont = Stopwatch.StartNew();
                    while (swCont.ElapsedMilliseconds < 450)
                    {
                        Application.DoEvents();
                        Thread.Sleep(10);
                    }
                    double t1 = f.CurrentTime;
                    bool cycleCont = swapped && (t0 >= 0.0 && t0 < 1.5) && (t1 > t0 + 0.15) && !f.IsEnginePaused;
                    if (!cycleCont) continuityOk = false;

                    cycleSummaries.Add(string.Format("C{0}({1:F3}->{2:F3}s,pre={3:F0}ms,backAtFade={4:F3}s,frontRem={5:F3}s,swap={6:F1}ms,bRen={7})",
                        cycle, t0, t1, f.LastPrestartMs, f.LastBackTimeAtFadeStart, f.LastFrontRemAtSwap, f.LastSwapElapsedMs, f.LastBackRenderedAtSwap));
                }
            }

            bool noError;
            string evs;
            lock (f.EventLog)
            {
                noError = string.IsNullOrEmpty(f.LastError) && !f.EventLog.Contains(Native.MF_EVENT_ERROR);
                evs = string.Join(",", f.EventLog);
            }

            string swapMsList;
            lock (f.SwapDurationsMs)
            {
                var parts = new List<string>();
                foreach (double ms in f.SwapDurationsMs) parts.Add(ms.ToString("F1"));
                swapMsList = string.Join(",", parts);
            }

            bool allOk = metaOk && f.IsDCompMode && f.SeamlessSwapCount >= 2 && f.CrossfadeStepsObserved >= 10 && continuityOk && noError;
            string report = string.Format(
                "SELFTEST-LOOP {0} | Video={1}x{2} Dur={3:F2}s DCompMode={4} Seamless={5} FadeMs={6} | Swaps={7} CrossfadeSteps={8} SwapMs=[{9}] | {10} | Continuity={11} NoError={12} | Events=[{13}] | Err='{14}'",
                allOk ? "OK" : "FAIL",
                f.VideoWidth, f.VideoHeight, dur, f.IsDCompMode, f.IsSeamlessLoopEnabled, f.LoopCrossfadeMs,
                f.SeamlessSwapCount, f.CrossfadeStepsObserved, swapMsList, string.Join(" ", cycleSummaries),
                continuityOk, noError, evs, f.LastError ?? "");

            File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "selftest_loop_result.txt"), report, Encoding.UTF8);
            Console.WriteLine(report);

            f.ShutdownMedia();
            f.Close();
            f.Dispose();
            return allOk ? 0 : 5;
        }

        private static int RunSelfTestBake(string videoPath, int fadeMs)
        {
            if (string.IsNullOrEmpty(videoPath) || !File.Exists(videoPath))
            {
                Console.Error.WriteLine("Usage: LiteVideoWallpaper.exe --selftest-bake <path-to-video.mp4> [fadeMs]");
                return 1;
            }
            string ff = VideoBaker.FindFfmpegPath();
            if (string.IsNullOrEmpty(ff))
            {
                Console.Error.WriteLine("SELFTEST-BAKE FAIL: ffmpeg.exe not found");
                return 2;
            }

            // 1. First call -> bakes fresh into BakedCache (or uses existing cache)
            var sw1 = Stopwatch.StartNew();
            string out1, err1;
            bool hit1;
            int progCalls = 0;
            bool ok1 = VideoBaker.BakeSynchronously(ff, videoPath, 2880, 1800, fadeMs,
                (pct, msg) => { progCalls++; }, () => false, out out1, out hit1, out err1);
            sw1.Stop();
            if (!ok1 || string.IsNullOrEmpty(out1) || !File.Exists(out1))
            {
                Console.Error.WriteLine("SELFTEST-BAKE FAIL #1: " + err1);
                return 3;
            }

            // 2. Second call -> MUST be instant cache hit!
            var sw2 = Stopwatch.StartNew();
            string out2, err2;
            bool hit2;
            bool ok2 = VideoBaker.BakeSynchronously(ff, videoPath, 2880, 1800, fadeMs,
                null, () => false, out out2, out hit2, out err2);
            sw2.Stop();

            // 3. Probe baked file metadata (must recognize comment=LiteVideoWallpaper_Baked & 2880x1800)
            VideoProbeInfo probe;
            string probeErr;
            bool probeOk = VideoBaker.ProbeVideo(ff, out1, out probe, out probeErr);

            // 4. Verify single-engine playback on newly baked file
            int playRc = RunSelfTest(out1, true);

            bool allOk = ok1 && ok2 && hit2 && probeOk && probe != null && probe.IsAlreadyBaked
                         && probe.Width == 2880 && probe.Height == 1800 && playRc == 0;
            string report = string.Format(
                "SELFTEST-BAKE {0} | Out={1} ({2:F1}MB) | Bake1={3:F1}s(Hit={4},Prog={5}) | Cache2={6:F0}ms(Hit={7}) | Probe={8}x{9} Dur={10:F2}s TagBaked={11} | SinglePlayRC={12}",
                allOk ? "OK" : "FAIL",
                Path.GetFileName(out1), new FileInfo(out1).Length / 1048576.0,
                sw1.Elapsed.TotalSeconds, hit1, progCalls,
                sw2.Elapsed.TotalMilliseconds, hit2,
                probe != null ? probe.Width : 0, probe != null ? probe.Height : 0,
                probe != null ? probe.Duration : 0.0, probe != null && probe.IsAlreadyBaked,
                playRc);
            File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "selftest_bake_result.txt"), report, Encoding.UTF8);
            Console.WriteLine(report);
            return allOk ? 0 : 6;
        }
    }
}
