using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace LiteVideoWallpaper
{
    internal sealed class VideoProbeInfo
    {
        public int Width;
        public int Height;
        public double Duration;
        public double Fps;
        public bool IsAlreadyBaked;
    }

    internal static class VideoBaker
    {
        private const string BakedCommentTag = "LiteVideoWallpaper_Baked_Overlap1000";
        public const double BakedOverlapSeconds = 1.000;
        private const string BakedCacheFolderName = "BakedCache";
        internal const string FfmpegDownloadUrl = "https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.1-essentials_build.zip";
        internal const string FfmpegExpectedSha256 = "b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd";

        public static string GetBakedCacheDir()
        {
            return Path.Combine(AppDomain.CurrentDomain.BaseDirectory, BakedCacheFolderName);
        }

        public static bool IsLikelyBakedPath(string videoPath)
        {
            if (string.IsNullOrEmpty(videoPath)) return false;
            try
            {
                string full = Path.GetFullPath(videoPath);
                string cacheDir = Path.GetFullPath(GetBakedCacheDir());
                if (full.StartsWith(cacheDir, StringComparison.OrdinalIgnoreCase))
                    return true;
                string name = Path.GetFileNameWithoutExtension(full) ?? "";
                if (name.IndexOf("无缝循环", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    name.IndexOf("_baked_", StringComparison.OrdinalIgnoreCase) >= 0)
                    return true;
            }
            catch { }
            return false;
        }

        public static string FindFfmpegPath()
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string[] localCandidates =
            {
                Path.Combine(baseDir, "tools", "ffmpeg.exe"),
                Path.Combine(baseDir, "ffmpeg.exe")
            };
            foreach (string c in localCandidates)
            {
                if (File.Exists(c)) return c;
            }

            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (string rawDir in pathEnv.Split(';'))
            {
                string d = (rawDir ?? "").Trim().Trim('"');
                if (string.IsNullOrEmpty(d)) continue;
                try
                {
                    string candidate = Path.Combine(d, "ffmpeg.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }
            return null;
        }

        public static string ComputeCacheOutputPath(string sourcePath, int outW, int outH, int fadeMs)
        {
            string cacheDir = GetBakedCacheDir();
            Directory.CreateDirectory(cacheDir);

            FileInfo fi = new FileInfo(sourcePath);
            string sig = string.Format(CultureInfo.InvariantCulture, "{0}|{1}|{2}|{3}x{4}|{5}",
                Path.GetFullPath(sourcePath).ToLowerInvariant(),
                fi.Length,
                fi.LastWriteTimeUtc.Ticks,
                outW, outH, fadeMs);

            string hash8;
            using (var sha = SHA256.Create())
            {
                byte[] b = sha.ComputeHash(Encoding.UTF8.GetBytes(sig));
                var sb = new StringBuilder(8);
                for (int i = 0; i < 4; i++) sb.Append(b[i].ToString("x2"));
                hash8 = sb.ToString();
            }

            string rawName = Path.GetFileNameWithoutExtension(sourcePath) ?? "wallpaper";
            var clean = new StringBuilder(rawName.Length);
            foreach (char ch in rawName)
            {
                if (Array.IndexOf(Path.GetInvalidFileNameChars(), ch) < 0) clean.Append(ch);
            }
            string safeName = clean.ToString().Trim();
            if (safeName.Length > 40) safeName = safeName.Substring(0, 40);
            if (safeName.Length == 0) safeName = "wallpaper";

            string fadeTag = fadeMs > 0 ? string.Format(CultureInfo.InvariantCulture, "{0:0.#}s", fadeMs / 1000.0) : "0s";
            string fileName = string.Format(CultureInfo.InvariantCulture, "{0}_{1}x{2}_{3}_ol1000_baked_{4}.mp4",
                safeName, outW, outH, fadeTag, hash8);
            return Path.Combine(cacheDir, fileName);
        }

        public static bool ProbeVideo(string ffmpegPath, string videoPath, out VideoProbeInfo info, out string error)
        {
            info = null;
            error = null;
            if (string.IsNullOrEmpty(ffmpegPath) || !File.Exists(ffmpegPath))
            {
                error = "未找到 ffmpeg.exe";
                return false;
            }
            if (string.IsNullOrEmpty(videoPath) || !File.Exists(videoPath))
            {
                error = "视频文件不存在: " + videoPath;
                return false;
            }

            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = ffmpegPath,
                    Arguments = "-hide_banner -i \"" + videoPath + "\"",
                    UseShellExecute = false,
                    RedirectStandardError = true,
                    RedirectStandardOutput = true,
                    CreateNoWindow = true,
                    StandardErrorEncoding = Encoding.UTF8
                };
                using (var proc = Process.Start(psi))
                {
                    string stderr = proc.StandardError.ReadToEnd();
                    proc.WaitForExit(8000);

                    var res = new VideoProbeInfo();
                    res.IsAlreadyBaked = stderr.IndexOf(BakedCommentTag, StringComparison.OrdinalIgnoreCase) >= 0;

                    Match mDur = Regex.Match(stderr, @"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)");
                    if (mDur.Success)
                    {
                        double hh = double.Parse(mDur.Groups[1].Value, CultureInfo.InvariantCulture);
                        double mm = double.Parse(mDur.Groups[2].Value, CultureInfo.InvariantCulture);
                        double ss = double.Parse(mDur.Groups[3].Value, CultureInfo.InvariantCulture);
                        res.Duration = hh * 3600.0 + mm * 60.0 + ss;
                    }

                    Match mVid = Regex.Match(stderr, @"Stream\s+#\d+:\d+.*?Video:.*?(?:,\s*)(\d{2,5})x(\d{2,5})(?:\s|\[|,|$)");
                    if (mVid.Success)
                    {
                        res.Width = int.Parse(mVid.Groups[1].Value, CultureInfo.InvariantCulture);
                        res.Height = int.Parse(mVid.Groups[2].Value, CultureInfo.InvariantCulture);
                    }

                    Match mFps = Regex.Match(stderr, @"Stream\s+#\d+:\d+.*?Video:.*?(\d+(?:\.\d+)?)\s*fps");
                    if (mFps.Success)
                    {
                        res.Fps = double.Parse(mFps.Groups[1].Value, CultureInfo.InvariantCulture);
                    }
                    if (res.Fps <= 1.0 || res.Fps > 240.0) res.Fps = 30.0;

                    if (res.Width <= 0 || res.Height <= 0 || res.Duration <= 0.1)
                    {
                        error = "无法解析视频分辨率或时长。";
                        return false;
                    }

                    info = res;
                    return true;
                }
            }
            catch (Exception ex)
            {
                error = "读取视频信息失败: " + ex.Message;
                return false;
            }
        }

        public static void ComputeTargetGeometry(
            int srcW, int srcH, int monW, int monH,
            out int cropW, out int cropH, out int cropX, out int cropY,
            out int outW, out int outH)
        {
            if (monW <= 0 || monH <= 0) { monW = srcW; monH = srcH; }
            double monAspect = (double)monW / monH;
            double srcAspect = (double)srcW / srcH;

            if (srcAspect > monAspect + 0.001)
            {
                cropH = srcH;
                cropW = (int)Math.Round(srcH * monAspect);
            }
            else if (srcAspect < monAspect - 0.001)
            {
                cropW = srcW;
                cropH = (int)Math.Round(srcW / monAspect);
            }
            else
            {
                cropW = srcW;
                cropH = srcH;
            }

            cropW = MakeEven(Math.Max(2, Math.Min(srcW, cropW)));
            cropH = MakeEven(Math.Max(2, Math.Min(srcH, cropH)));
            cropX = MakeEven(Math.Max(0, (srcW - cropW) / 2));
            cropY = MakeEven(Math.Max(0, (srcH - cropH) / 2));

            // Never upscale beyond cropped source resolution
            if (cropW > monW || cropH > monH)
            {
                outW = MakeEven(Math.Max(2, monW));
                outH = MakeEven(Math.Max(2, monH));
            }
            else
            {
                outW = cropW;
                outH = cropH;
            }
        }

        private static int MakeEven(int v)
        {
            return (v & ~1);
        }

        public static double ComputeEffectiveFadeSec(double duration, int requestedFadeMs)
        {
            if (requestedFadeMs <= 0 || duration <= 1.2) return 0.0;
            double req = requestedFadeMs / 1000.0;
            double maxSafe = Math.Max(0.0, (duration - 0.6) * 0.35);
            double eff = Math.Min(req, maxSafe);
            return eff >= 0.1 ? Math.Round(eff, 3) : 0.0;
        }

        public static bool BakeSynchronously(
            string ffmpegPath,
            string sourcePath,
            int targetMonW,
            int targetMonH,
            int requestedFadeMs,
            Action<double, string> onProgress,
            Func<bool> isCancelled,
            out string outputPath,
            out bool cacheHit,
            out string error)
        {
            outputPath = null;
            cacheHit = false;
            error = null;

            VideoProbeInfo info;
            if (!ProbeVideo(ffmpegPath, sourcePath, out info, out error))
                return false;

            int cropW, cropH, cropX, cropY, outW, outH;
            ComputeTargetGeometry(info.Width, info.Height, targetMonW, targetMonH,
                out cropW, out cropH, out cropX, out cropY, out outW, out outH);

            double effFadeSec = ComputeEffectiveFadeSec(info.Duration, requestedFadeMs);
            int effFadeMs = (int)Math.Round(effFadeSec * 1000.0);

            string dstPath = ComputeCacheOutputPath(sourcePath, outW, outH, effFadeMs);
            if (File.Exists(dstPath) && new FileInfo(dstPath).Length > 10240)
            {
                outputPath = dstPath;
                cacheHit = true;
                if (onProgress != null) onProgress(1.0, "已命中本地烘焙缓存");
                return true;
            }

            string tmpPath = dstPath + ".tmp.mp4";
            try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }

            double overlapSec = (info.Duration >= 2.0) ? BakedOverlapSeconds : 0.0;
            double outDur = ((effFadeSec > 0.05) ? Math.Max(0.5, info.Duration - effFadeSec) : info.Duration) + overlapSec;
            double fps = info.Fps;
            // 5-second GOP (e.g. 150 frames @ 30fps) + ref=2 + bframes=0 minimizes both CPU demux/CABAC overhead and DXVA DPB VRAM
            int gop = Math.Max(60, Math.Min(300, (int)Math.Round(fps * 5.0)));

            string baseScale = string.Format(CultureInfo.InvariantCulture,
                "crop={0}:{1}:{2}:{3},scale={4}:{5}:flags=lanczos",
                cropW, cropH, cropX, cropY, outW, outH);

            string filterComplex;
            if (effFadeSec > 0.05 && overlapSec > 0.05)
            {
                // Append exact 0.500s pixel-identical overlap tail (orig [fade .. fade+0.5]) so phase-locked
                // handoff transitions frame-for-frame with 0ms freeze, 0 skipped frames, and 0 EOF flush!
                double offset = Math.Max(0.1, info.Duration - 2.0 * effFadeSec);
                double tailEnd = Math.Min(info.Duration, effFadeSec + overlapSec);
                filterComplex = string.Format(CultureInfo.InvariantCulture,
                    "[0:v]{0},fps={1:0.###},split=3[main][head][tail];" +
                    "[main]trim=start={2:0.###}:end={3:0.###},setpts=PTS-STARTPTS[m];" +
                    "[head]trim=start=0:end={2:0.###},setpts=PTS-STARTPTS[h];" +
                    "[m][h]xfade=transition=fade:duration={2:0.###}:offset={4:0.###}[loop];" +
                    "[tail]trim=start={2:0.###}:end={5:0.###},setpts=PTS-STARTPTS[ol];" +
                    "[loop][ol]concat=n=2:v=1:a=0,format=yuv420p[v]",
                    baseScale, fps, effFadeSec, info.Duration, offset, tailEnd);
            }
            else if (effFadeSec > 0.05)
            {
                double offset = Math.Max(0.1, info.Duration - 2.0 * effFadeSec);
                filterComplex = string.Format(CultureInfo.InvariantCulture,
                    "[0:v]{0},fps={1:0.###},split[main][head];" +
                    "[main]trim=start={2:0.###}:end={3:0.###},setpts=PTS-STARTPTS[m];" +
                    "[head]trim=start=0:end={2:0.###},setpts=PTS-STARTPTS[h];" +
                    "[m][h]xfade=transition=fade:duration={2:0.###}:offset={4:0.###},format=yuv420p[v]",
                    baseScale, fps, effFadeSec, info.Duration, offset);
            }
            else if (overlapSec > 0.05)
            {
                filterComplex = string.Format(CultureInfo.InvariantCulture,
                    "[0:v]{0},fps={1:0.###},split=2[main][tail];" +
                    "[main]setpts=PTS-STARTPTS[m];" +
                    "[tail]trim=start=0:end={2:0.###},setpts=PTS-STARTPTS[ol];" +
                    "[m][ol]concat=n=2:v=1:a=0,format=yuv420p[v]",
                    baseScale, fps, overlapSec);
            }
            else
            {
                filterComplex = string.Format(CultureInfo.InvariantCulture,
                    "[0:v]{0},format=yuv420p[v]",
                    baseScale);
            }

            string args = string.Format(CultureInfo.InvariantCulture,
                "-y -v error -progress pipe:1 -nostats -i \"{0}\" " +
                "-filter_complex \"{1}\" -map \"[v]\" " +
                "-c:v libx264 -preset medium -crf 19 -pix_fmt yuv420p -profile:v high " +
                "-x264-params \"ref=2:bframes=0:keyint={2}:min-keyint={2}:scenecut=0\" " +
                "-metadata comment={3} -movflags +faststart -an \"{4}\"",
                sourcePath, filterComplex, gop, BakedCommentTag, tmpPath);

            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = ffmpegPath,
                    Arguments = args,
                    UseShellExecute = false,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    CreateNoWindow = true,
                    StandardOutputEncoding = Encoding.UTF8,
                    StandardErrorEncoding = Encoding.UTF8
                };

                using (var proc = Process.Start(psi))
                {
                    try { proc.PriorityClass = ProcessPriorityClass.BelowNormal; } catch { }

                    var stderrBuf = new StringBuilder();
                    proc.ErrorDataReceived += (s, ev) =>
                    {
                        if (!string.IsNullOrEmpty(ev.Data))
                        {
                            lock (stderrBuf) { if (stderrBuf.Length < 2048) stderrBuf.AppendLine(ev.Data); }
                        }
                    };
                    proc.BeginErrorReadLine();

                    string line;
                    while ((line = proc.StandardOutput.ReadLine()) != null)
                    {
                        if (isCancelled != null && isCancelled())
                        {
                            try { proc.Kill(); } catch { }
                            try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
                            error = "已取消烘焙";
                            return false;
                        }

                        if (line.StartsWith("out_time_us=", StringComparison.Ordinal))
                        {
                            long us;
                            if (long.TryParse(line.Substring(12), NumberStyles.Integer, CultureInfo.InvariantCulture, out us) && us >= 0)
                            {
                                double sec = us / 1000000.0;
                                double pct = Math.Min(0.99, Math.Max(0.0, sec / Math.Max(0.1, outDur)));
                                if (onProgress != null)
                                {
                                    string msg = string.Format(CultureInfo.InvariantCulture,
                                        "正在编码 {0}x{1} · {2:0.#}s 无缝循环 ({3:0.0}s / {4:0.0}s)...",
                                        outW, outH, effFadeSec, Math.Min(sec, outDur), outDur);
                                    onProgress(pct, msg);
                                }
                            }
                        }
                    }

                    proc.WaitForExit();
                    if (isCancelled != null && isCancelled())
                    {
                        try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
                        error = "已取消烘焙";
                        return false;
                    }
                    if (proc.ExitCode != 0 || !File.Exists(tmpPath) || new FileInfo(tmpPath).Length < 4096)
                    {
                        try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
                        string errDetail;
                        lock (stderrBuf) { errDetail = stderrBuf.ToString().Trim(); }
                        error = "FFmpeg 编码失败 (ExitCode=" + proc.ExitCode + ")" + (string.IsNullOrEmpty(errDetail) ? "" : ": " + errDetail);
                        return false;
                    }
                }

                if (File.Exists(dstPath)) File.Delete(dstPath);
                File.Move(tmpPath, dstPath);

                outputPath = dstPath;
                if (onProgress != null) onProgress(1.0, "烘焙完成！");
                return true;
            }
            catch (Exception ex)
            {
                try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
                error = "烘焙过程异常: " + ex.Message;
                return false;
            }
        }

        internal static string ComputeFileSha256(string filePath)
        {
            using (var sha = SHA256.Create())
            using (var fs = File.OpenRead(filePath))
            {
                byte[] hash = sha.ComputeHash(fs);
                var sb = new StringBuilder(hash.Length * 2);
                for (int i = 0; i < hash.Length; i++)
                {
                    sb.Append(hash[i].ToString("x2", CultureInfo.InvariantCulture));
                }
                return sb.ToString();
            }
        }

        internal static bool VerifyFileSha256(string filePath, string expectedSha256, out string actualSha256)
        {
            actualSha256 = ComputeFileSha256(filePath);
            if (string.IsNullOrEmpty(expectedSha256)) return false;
            return string.Equals(actualSha256, expectedSha256.Trim(), StringComparison.OrdinalIgnoreCase);
        }

        public static bool DownloadPortableFfmpeg(Action<string> onStatus, Func<bool> isCancelled, out string ffmpegPath, out string error)
        {
            ffmpegPath = null;
            error = null;
            string toolsDir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "tools");
            string zipPath = Path.Combine(toolsDir, "ffmpeg_dl.zip");
            string extractDir = Path.Combine(toolsDir, "_extract");
            string finalExe = Path.Combine(toolsDir, "ffmpeg.exe");

            try
            {
                Directory.CreateDirectory(toolsDir);
                if (onStatus != null) onStatus("正在下载便携版 FFmpeg 到 tools 目录（仅首次需要）...");

                var psi = new ProcessStartInfo
                {
                    FileName = "curl.exe",
                    Arguments = "-sSL --fail -o \"" + zipPath + "\" \"" + FfmpegDownloadUrl + "\"",
                    UseShellExecute = false,
                    CreateNoWindow = true
                };
                using (var p = Process.Start(psi))
                {
                    while (!p.WaitForExit(200))
                    {
                        if (isCancelled != null && isCancelled())
                        {
                            try { p.Kill(); } catch { }
                            try { if (File.Exists(zipPath)) File.Delete(zipPath); } catch { }
                            error = "已取消下载 FFmpeg";
                            return false;
                        }
                    }
                    if (p.ExitCode != 0 || !File.Exists(zipPath))
                    {
                        error = "下载便携版 FFmpeg 失败，请检查网络连接或手动将 ffmpeg.exe 放到 tools 目录。";
                        return false;
                    }
                }

                if (onStatus != null) onStatus("正在校验 FFmpeg 压缩包 SHA-256...");
                string actualSha256;
                if (!VerifyFileSha256(zipPath, FfmpegExpectedSha256, out actualSha256))
                {
                    error = "FFmpeg 压缩包 SHA-256 校验失败，已中止解压（预期: " + FfmpegExpectedSha256 + "，实际: " + actualSha256 + "）。";
                    return false;
                }

                if (onStatus != null) onStatus("正在解压 ffmpeg.exe...");
                if (Directory.Exists(extractDir)) Directory.Delete(extractDir, true);

                var psiUnzip = new ProcessStartInfo
                {
                    FileName = "powershell.exe",
                    Arguments = "-NoProfile -ExecutionPolicy Bypass -Command \"Expand-Archive -Path '" + zipPath.Replace("'", "''") + "' -DestinationPath '" + extractDir.Replace("'", "''") + "' -Force\"",
                    UseShellExecute = false,
                    RedirectStandardError = true,
                    CreateNoWindow = true,
                    StandardErrorEncoding = Encoding.UTF8
                };
                using (var p = Process.Start(psiUnzip))
                {
                    string unzipStderr = p.StandardError.ReadToEnd();
                    p.WaitForExit();
                    if (p.ExitCode != 0)
                    {
                        string detail = (unzipStderr ?? "").Trim();
                        error = "解压 FFmpeg 压缩包失败 (ExitCode=" + p.ExitCode + ")" + (string.IsNullOrEmpty(detail) ? "。" : ": " + detail);
                        return false;
                    }
                }

                if (!Directory.Exists(extractDir))
                {
                    error = "解压目录不存在，无法提取 ffmpeg.exe。";
                    return false;
                }

                string[] found = Directory.GetFiles(extractDir, "ffmpeg.exe", SearchOption.AllDirectories);
                if (found.Length == 0)
                {
                    error = "压缩包中未找到 ffmpeg.exe";
                    return false;
                }
                File.Copy(found[0], finalExe, true);
                ffmpegPath = finalExe;
                return true;
            }
            catch (Exception ex)
            {
                error = "安装便携版 FFmpeg 失败: " + ex.Message;
                return false;
            }
            finally
            {
                try { if (File.Exists(zipPath)) File.Delete(zipPath); } catch { }
                try { if (Directory.Exists(extractDir)) Directory.Delete(extractDir, true); } catch { }
            }
        }
    }

    internal sealed class BakeProgressForm : Form
    {
        private readonly string _sourcePath;
        private readonly int _targetMonW;
        private readonly int _targetMonH;
        private readonly int _fadeMs;

        private readonly Label _lblTitle;
        private readonly Label _lblDetail;
        private readonly ProgressBar _bar;
        private readonly Button _btnCancel;

        private volatile bool _cancelled;
        private volatile bool _finished;

        public string BakedOutputPath { get; private set; }
        public bool CacheHit { get; private set; }
        public string ErrorMessage { get; private set; }
        public bool Succeeded { get; private set; }

        public BakeProgressForm(string sourcePath, int targetMonW, int targetMonH, int fadeMs)
        {
            _sourcePath = sourcePath;
            _targetMonW = targetMonW;
            _targetMonH = targetMonH;
            _fadeMs = fadeMs;

            Text = "LiteVideoWallpaper · 极限省电壁纸烘焙";
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(460, 152);
            BackColor = Color.FromArgb(30, 30, 34);
            ForeColor = Color.FromArgb(240, 240, 244);
            Font = new Font("Microsoft YaHei UI", 9.5f);
            TopMost = true;

            string fadeLabel = fadeMs > 0
                ? string.Format(CultureInfo.InvariantCulture, "{0:0.#} 秒渐变无缝循环", fadeMs / 1000.0)
                : "点对点省电直循";

            _lblTitle = new Label
            {
                Text = "正在为极限省电模式生成烘焙壁纸 (" + fadeLabel + ")",
                Location = new Point(18, 16),
                Size = new Size(424, 24),
                Font = new Font("Microsoft YaHei UI", 10f, FontStyle.Bold),
                ForeColor = Color.White
            };

            _lblDetail = new Label
            {
                Text = "准备解析视频: " + Path.GetFileName(sourcePath),
                Location = new Point(18, 46),
                Size = new Size(424, 22),
                ForeColor = Color.FromArgb(185, 190, 200),
                AutoEllipsis = true
            };

            _bar = new ProgressBar
            {
                Location = new Point(18, 76),
                Size = new Size(424, 20),
                Minimum = 0,
                Maximum = 1000,
                Value = 0,
                Style = ProgressBarStyle.Marquee
            };

            _btnCancel = new Button
            {
                Text = "取消",
                Location = new Point(352, 108),
                Size = new Size(90, 30),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(52, 52, 60),
                ForeColor = Color.White
            };
            _btnCancel.FlatAppearance.BorderColor = Color.FromArgb(80, 80, 92);
            _btnCancel.Click += (s, e) =>
            {
                _cancelled = true;
                _btnCancel.Enabled = false;
                _lblDetail.Text = "正在取消...";
            };

            Controls.AddRange(new Control[] { _lblTitle, _lblDetail, _bar, _btnCancel });
            Shown += (s, e) => StartWorker();
            FormClosing += (s, e) =>
            {
                if (!_finished)
                {
                    _cancelled = true;
                    e.Cancel = true;
                    _btnCancel.Enabled = false;
                    _lblDetail.Text = "正在取消...";
                }
            };
        }

        private void UpdateUi(double progress, string text)
        {
            if (IsDisposed || !IsHandleCreated) return;
            try
            {
                BeginInvoke((Action)(() =>
                {
                    if (IsDisposed) return;
                    if (!string.IsNullOrEmpty(text)) _lblDetail.Text = text;
                    if (progress >= 0.0)
                    {
                        if (_bar.Style != ProgressBarStyle.Continuous) _bar.Style = ProgressBarStyle.Continuous;
                        int val = Math.Max(0, Math.Min(1000, (int)Math.Round(progress * 1000.0)));
                        _bar.Value = val;
                    }
                }));
            }
            catch { }
        }

        private void StartWorker()
        {
            ThreadPool.QueueUserWorkItem(_ =>
            {
                string ffmpeg = VideoBaker.FindFfmpegPath();
                string err = null;
                if (string.IsNullOrEmpty(ffmpeg))
                {
                    bool userConfirmed = false;
                    try
                    {
                        Invoke((Action)(() =>
                        {
                            var dr = MessageBox.Show(
                                this,
                                "自动烘焙极限省电壁纸需要便携版 FFmpeg。\n\n是否现在自动下载到软件目录的 tools\\ffmpeg.exe（不修改系统环境）？",
                                "LiteVideoWallpaper",
                                MessageBoxButtons.YesNo,
                                MessageBoxIcon.Question);
                            userConfirmed = (dr == DialogResult.Yes);
                        }));
                    }
                    catch { }

                    if (!userConfirmed)
                    {
                        FinishWorker(false, null, false, "未找到 FFmpeg，已取消烘焙。");
                        return;
                    }

                    if (!VideoBaker.DownloadPortableFfmpeg(msg => UpdateUi(-1.0, msg), () => _cancelled, out ffmpeg, out err))
                    {
                        FinishWorker(false, null, false, err);
                        return;
                    }
                }

                string outPath;
                bool hit;
                bool ok = VideoBaker.BakeSynchronously(
                    ffmpeg, _sourcePath, _targetMonW, _targetMonH, _fadeMs,
                    (pct, msg) => UpdateUi(pct, msg),
                    () => _cancelled,
                    out outPath, out hit, out err);

                FinishWorker(ok, outPath, hit, err);
            });
        }

        private void FinishWorker(bool ok, string outPath, bool hit, string err)
        {
            Succeeded = ok;
            BakedOutputPath = outPath;
            CacheHit = hit;
            ErrorMessage = err;
            _finished = true;

            try
            {
                if (!IsDisposed && IsHandleCreated)
                {
                    BeginInvoke((Action)(() =>
                    {
                        if (IsDisposed) return;
                        DialogResult = ok ? DialogResult.OK : DialogResult.Cancel;
                        Close();
                    }));
                }
            }
            catch { }
        }
    }
}
