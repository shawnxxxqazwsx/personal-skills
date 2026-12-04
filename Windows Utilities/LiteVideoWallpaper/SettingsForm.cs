using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace LiteVideoWallpaper
{
    internal sealed class MultiScreenSettingsForm : Form
    {
        private const string VideoFileFilter =
            "视频文件 (*.mp4;*.mkv;*.webm;*.mov;*.avi;*.wmv;*.m4v)|*.mp4;*.mkv;*.webm;*.mov;*.avi;*.wmv;*.m4v|所有文件 (*.*)|*.*";

        private const int WM_DPICHANGED = 0x02E0;

        private static class Theme
        {
            // Background layers
            public static readonly Color WindowBg = Color.FromArgb(0x18, 0x1A, 0x1F);
            public static readonly Color SurfaceBg = Color.FromArgb(0x20, 0x23, 0x2A);
            public static readonly Color SurfaceHoverBg = Color.FromArgb(0x27, 0x2B, 0x34);
            public static readonly Color SelectedRowBg = Color.FromArgb(0x21, 0x2B, 0x3A);
            public static readonly Color RecessedBg = Color.FromArgb(0x14, 0x16, 0x1B);
            public static readonly Color FooterBg = Color.FromArgb(0x16, 0x18, 0x1D);

            // Borders & dividers
            public static readonly Color BorderSubtle = Color.FromArgb(0x2E, 0x33, 0x3D);
            public static readonly Color BorderControl = Color.FromArgb(0x3E, 0x45, 0x53);
            public static readonly Color BorderSelectedRow = Color.FromArgb(0x3B, 0x6E, 0x9C);
            public static readonly Color HighlightCyan = Color.FromArgb(0x4C, 0xC2, 0xFF);
            public static readonly Color HighlightGlow = Color.FromArgb(64, 0x4C, 0xC2, 0xFF);

            // Buttons
            public static readonly Color PrimaryNormal = Color.FromArgb(0x00, 0x78, 0xD4);
            public static readonly Color PrimaryHover = Color.FromArgb(0x1A, 0x86, 0xD9);
            public static readonly Color PrimaryPressed = Color.FromArgb(0x00, 0x6C, 0xBE);
            public static readonly Color PrimaryText = Color.FromArgb(0xFF, 0xFF, 0xFF);

            public static readonly Color SecondaryNormal = Color.FromArgb(0x2A, 0x2E, 0x38);
            public static readonly Color SecondaryHover = Color.FromArgb(0x34, 0x39, 0x46);
            public static readonly Color SecondaryPressed = Color.FromArgb(0x1E, 0x21, 0x28);
            public static readonly Color DisabledBg = Color.FromArgb(0x1D, 0x20, 0x26);
            public static readonly Color DisabledText = Color.FromArgb(0x59, 0x60, 0x6D);

            // Canvas monitor tiles
            public static readonly Color TileSelectedBg = Color.FromArgb(0x1F, 0x30, 0x47);
            public static readonly Color TileEnabledBg = Color.FromArgb(0x26, 0x2B, 0x36);
            public static readonly Color TileEnabledHoverBg = Color.FromArgb(0x2E, 0x35, 0x43);
            public static readonly Color TileEnabledBorder = Color.FromArgb(0x48, 0x51, 0x62);
            public static readonly Color TileEnabledHoverBorder = Color.FromArgb(0x6E, 0x7B, 0x91);
            public static readonly Color TileDisabledBg = Color.FromArgb(0x19, 0x1B, 0x20);
            public static readonly Color TileDisabledBorder = Color.FromArgb(0x30, 0x34, 0x3E);

            // Semantic status & badges
            public static readonly Color ActiveDot = Color.FromArgb(0x3F, 0xB9, 0x50);
            public static readonly Color DisabledDot = Color.FromArgb(0x6E, 0x76, 0x81);

            public static readonly Color BadgePrimaryBg = Color.FromArgb(0x00, 0x5F, 0xB8);
            public static readonly Color BadgePrimaryFg = Color.FromArgb(0xFF, 0xFF, 0xFF);

            public static readonly Color BadgeSyncBg = Color.FromArgb(0x17, 0x31, 0x4A);
            public static readonly Color BadgeSyncFg = Color.FromArgb(0x6C, 0xB6, 0xFF);

            public static readonly Color BadgeIndepBg = Color.FromArgb(0x2B, 0x21, 0x40);
            public static readonly Color BadgeIndepFg = Color.FromArgb(0xD2, 0xA8, 0xFF);

            public static readonly Color BadgeDefaultBg = Color.FromArgb(0x25, 0x29, 0x32);
            public static readonly Color BadgeDefaultFg = Color.FromArgb(0x9C, 0xA3, 0xAF);

            public static readonly Color BadgeOffBg = Color.FromArgb(0x24, 0x27, 0x2E);
            public static readonly Color BadgeOffFg = Color.FromArgb(0x6E, 0x76, 0x81);

            public static readonly Color WarningBg = Color.FromArgb(0x33, 0x27, 0x15);
            public static readonly Color WarningBorder = Color.FromArgb(0x7A, 0x58, 0x1B);
            public static readonly Color WarningFg = Color.FromArgb(0xF2, 0xCC, 0x60);

            // Text hierarchy
            public static readonly Color TextPrimary = Color.FromArgb(0xF0, 0xF3, 0xF6);
            public static readonly Color TextSecondary = Color.FromArgb(0x9C, 0xA3, 0xAF);
            public static readonly Color TextMuted = Color.FromArgb(0x6B, 0x72, 0x80);

            public static readonly string FontFamilyName = PickFontFamily();

            private static string PickFontFamily()
            {
                try
                {
                    using (Font f = new Font("Microsoft YaHei UI", 12f, FontStyle.Regular, GraphicsUnit.Pixel))
                    {
                        if (string.Equals(f.Name, "Microsoft YaHei UI", StringComparison.OrdinalIgnoreCase))
                            return "Microsoft YaHei UI";
                    }
                }
                catch { }
                return "Segoe UI";
            }

            public static GraphicsPath CreateRoundedRect(RectangleF rect, float radius)
            {
                GraphicsPath path = new GraphicsPath();
                if (rect.Width <= 0.5f || rect.Height <= 0.5f)
                {
                    return path;
                }
                float r = Math.Max(0f, Math.Min(radius, Math.Min(rect.Width, rect.Height) / 2f));
                if (r <= 0.25f)
                {
                    path.AddRectangle(rect);
                    path.CloseFigure();
                    return path;
                }
                float d = r * 2f;
                path.AddArc(rect.X, rect.Y, d, d, 180f, 90f);
                path.AddArc(rect.Right - d, rect.Y, d, d, 270f, 90f);
                path.AddArc(rect.Right - d, rect.Bottom - d, d, d, 0f, 90f);
                path.AddArc(rect.X, rect.Bottom - d, d, d, 90f, 90f);
                path.CloseFigure();
                return path;
            }

            public static void DrawBadge(Graphics g, Font font, string text, RectangleF rect, float radius, Color bg, Color fg)
            {
                if (rect.Width <= 2f || rect.Height <= 2f) return;
                using (GraphicsPath path = CreateRoundedRect(rect, radius))
                using (SolidBrush br = new SolidBrush(bg))
                {
                    g.FillPath(br, path);
                }
                TextRenderer.DrawText(g, text, font, Rectangle.Round(rect), fg,
                    TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter |
                    TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            }

            public static void DrawWarningTriangle(Graphics g, RectangleF rect, Color color)
            {
                if (rect.Width <= 2f || rect.Height <= 2f) return;
                PointF top = new PointF(rect.X + rect.Width / 2f, rect.Y + 1f);
                PointF br = new PointF(rect.Right - 1f, rect.Bottom - 1f);
                PointF bl = new PointF(rect.X + 1f, rect.Bottom - 1f);

                using (Pen pen = new Pen(color, Math.Max(1.3f, rect.Width / 10f)))
                {
                    pen.LineJoin = LineJoin.Round;
                    g.DrawPolygon(pen, new PointF[] { top, br, bl });
                }

                float cx = rect.X + rect.Width / 2f;
                float lineTop = rect.Y + rect.Height * 0.36f;
                float lineBot = rect.Y + rect.Height * 0.66f;
                using (Pen exPen = new Pen(color, Math.Max(1.3f, rect.Width / 9f)))
                {
                    exPen.StartCap = LineCap.Round;
                    exPen.EndCap = LineCap.Round;
                    g.DrawLine(exPen, cx, lineTop, cx, lineBot);
                }

                float dotSize = Math.Max(1.8f, rect.Width * 0.14f);
                using (SolidBrush dbr = new SolidBrush(color))
                {
                    g.FillEllipse(dbr, cx - dotSize / 2f, rect.Y + rect.Height * 0.76f - dotSize / 2f, dotSize, dotSize);
                }
            }

            public static void DrawRefreshIcon(Graphics g, RectangleF rect, Color color)
            {
                if (rect.Width <= 4f || rect.Height <= 4f) return;
                float stroke = Math.Max(1.3f, rect.Width / 9.5f);
                RectangleF arcRect = new RectangleF(rect.X + 1.5f, rect.Y + 1.5f, rect.Width - 3f, rect.Height - 3f);
                using (Pen pen = new Pen(color, stroke))
                {
                    pen.StartCap = LineCap.Round;
                    pen.EndCap = LineCap.Round;
                    g.DrawArc(pen, arcRect, -45f, 290f);
                }

                // Arrow head near top-right of the 290-degree arc (around -45 deg)
                float cx = arcRect.X + arcRect.Width / 2f;
                float cy = arcRect.Y + arcRect.Height / 2f;
                float r = arcRect.Width / 2f;
                double rad = -45.0 * Math.PI / 180.0;
                float ax = cx + (float)(r * Math.Cos(rad));
                float ay = cy + (float)(r * Math.Sin(rad));
                float sz = Math.Max(2.6f, rect.Width * 0.24f);

                PointF[] arrow = new PointF[]
                {
                    new PointF(ax + sz * 0.4f, ay - sz * 0.9f),
                    new PointF(ax + sz * 0.55f, ay + sz * 0.55f),
                    new PointF(ax - sz * 0.85f, ay + sz * 0.25f)
                };
                using (SolidBrush br = new SolidBrush(color))
                {
                    g.FillPolygon(br, arrow);
                }
            }

            public static void DrawSyncArrowsIcon(Graphics g, RectangleF rect, Color color)
            {
                if (rect.Width <= 4f || rect.Height <= 4f) return;
                float stroke = Math.Max(1.3f, rect.Width / 9.5f);
                RectangleF arcRect = new RectangleF(rect.X + 1.5f, rect.Y + 1.5f, rect.Width - 3f, rect.Height - 3f);
                using (Pen pen = new Pen(color, stroke))
                {
                    pen.StartCap = LineCap.Round;
                    pen.EndCap = LineCap.Round;
                    g.DrawArc(pen, arcRect, -150f, 130f);
                    g.DrawArc(pen, arcRect, 30f, 130f);
                }

                float cx = arcRect.X + arcRect.Width / 2f;
                float cy = arcRect.Y + arcRect.Height / 2f;
                float r = arcRect.Width / 2f;
                float sz = Math.Max(2.4f, rect.Width * 0.22f);

                // Top-right arrow at -20 deg
                double rad1 = -20.0 * Math.PI / 180.0;
                float x1 = cx + (float)(r * Math.Cos(rad1));
                float y1 = cy + (float)(r * Math.Sin(rad1));
                PointF[] a1 = new PointF[]
                {
                    new PointF(x1 + sz * 0.35f, y1 - sz * 0.85f),
                    new PointF(x1 + sz * 0.45f, y1 + sz * 0.55f),
                    new PointF(x1 - sz * 0.8f, y1 + sz * 0.1f)
                };

                // Bottom-left arrow at 160 deg
                double rad2 = 160.0 * Math.PI / 180.0;
                float x2 = cx + (float)(r * Math.Cos(rad2));
                float y2 = cy + (float)(r * Math.Sin(rad2));
                PointF[] a2 = new PointF[]
                {
                    new PointF(x2 - sz * 0.35f, y2 + sz * 0.85f),
                    new PointF(x2 - sz * 0.45f, y2 - sz * 0.55f),
                    new PointF(x2 + sz * 0.8f, y2 - sz * 0.1f)
                };

                using (SolidBrush br = new SolidBrush(color))
                {
                    g.FillPolygon(br, a1);
                    g.FillPolygon(br, a2);
                }
            }
        }

        private sealed class FontSet : IDisposable
        {
            public Font CanvasIndex;
            public Font Section;
            public Font Body;
            public Font Caption;

            public void Rebuild(float scale)
            {
                Dispose();
                CanvasIndex = new Font(Theme.FontFamilyName, Math.Max(10f, (float)Math.Round(18f * scale)), FontStyle.Bold, GraphicsUnit.Pixel);
                Section = new Font(Theme.FontFamilyName, Math.Max(9f, (float)Math.Round(13f * scale)), FontStyle.Bold, GraphicsUnit.Pixel);
                Body = new Font(Theme.FontFamilyName, Math.Max(9f, (float)Math.Round(12f * scale)), FontStyle.Regular, GraphicsUnit.Pixel);
                Caption = new Font(Theme.FontFamilyName, Math.Max(8f, (float)Math.Round(11f * scale)), FontStyle.Regular, GraphicsUnit.Pixel);
            }

            public void Dispose()
            {
                if (CanvasIndex != null) { CanvasIndex.Dispose(); CanvasIndex = null; }
                if (Section != null) { Section.Dispose(); Section = null; }
                if (Body != null) { Body.Dispose(); Body = null; }
                if (Caption != null) { Caption.Dispose(); Caption = null; }
            }
        }

        private static class WindowNative
        {
            private const int DWMWA_USE_IMMERSIVE_DARK_MODE_BEFORE_20H1 = 19;
            private const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
            private const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
            private const int DWMWCP_ROUND = 2;

            public const uint SWP_NOZORDER = 0x0004;
            public const uint SWP_NOACTIVATE = 0x0010;

            [StructLayout(LayoutKind.Sequential)]
            public struct WINRECT
            {
                public int Left;
                public int Top;
                public int Right;
                public int Bottom;
            }

            [DllImport("dwmapi.dll", PreserveSig = true)]
            private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

            [DllImport("user32.dll")]
            private static extern uint GetDpiForWindow(IntPtr hwnd);

            [DllImport("user32.dll", SetLastError = true)]
            public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

            public static void ApplyWin11WindowChrome(IntPtr hwnd)
            {
                if (hwnd == IntPtr.Zero) return;
                int dark = 1;
                try
                {
                    int hr = DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, ref dark, sizeof(int));
                    if (hr != 0)
                    {
                        DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE_BEFORE_20H1, ref dark, sizeof(int));
                    }
                }
                catch { }

                try
                {
                    int corner = DWMWCP_ROUND;
                    DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, ref corner, sizeof(int));
                }
                catch { }
            }

            public static float GetDpiScale(Control control)
            {
                try
                {
                    if (control != null && control.IsHandleCreated)
                    {
                        uint dpi = GetDpiForWindow(control.Handle);
                        if (dpi >= 96) return dpi / 96f;
                    }
                }
                catch { }

                try
                {
                    using (Graphics g = Graphics.FromHwnd(IntPtr.Zero))
                    {
                        if (g.DpiX >= 96f) return g.DpiX / 96f;
                    }
                }
                catch { }
                return 1f;
            }
        }

        private sealed class DoubleBufferedPanel : Panel
        {
            public DoubleBufferedPanel()
            {
                SetStyle(ControlStyles.AllPaintingInWmPaint |
                         ControlStyles.UserPaint |
                         ControlStyles.OptimizedDoubleBuffer |
                         ControlStyles.ResizeRedraw, true);
                DoubleBuffered = true;
            }
        }

        private enum ButtonKind
        {
            Secondary,
            Primary,
            TextLink
        }

        private enum ButtonGlyph
        {
            None,
            SyncArrows,
            RefreshArc
        }

        private sealed class StyledButton : Control
        {
            private bool _hovered;
            private bool _pressed;
            private ButtonKind _kind = ButtonKind.Secondary;
            private ButtonGlyph _glyph = ButtonGlyph.None;
            private float _scale = 1f;
            private int _cornerRadiusPx = 5;

            public ButtonKind Kind
            {
                get { return _kind; }
                set { _kind = value; Invalidate(); }
            }

            public ButtonGlyph Glyph
            {
                get { return _glyph; }
                set { _glyph = value; Invalidate(); }
            }

            public int CornerRadiusPx
            {
                get { return _cornerRadiusPx; }
                set { _cornerRadiusPx = value; Invalidate(); }
            }

            public void SetScale(float scale, Font font)
            {
                _scale = scale;
                if (font != null) Font = font;
                Invalidate();
            }

            public StyledButton()
            {
                SetStyle(ControlStyles.AllPaintingInWmPaint |
                         ControlStyles.UserPaint |
                         ControlStyles.OptimizedDoubleBuffer |
                         ControlStyles.ResizeRedraw |
                         ControlStyles.Selectable |
                         ControlStyles.SupportsTransparentBackColor, true);
                BackColor = Color.Transparent;
                TabStop = true;
                Cursor = Cursors.Hand;
            }

            protected override void OnMouseEnter(EventArgs e)
            {
                base.OnMouseEnter(e);
                _hovered = true;
                Invalidate();
            }

            protected override void OnMouseLeave(EventArgs e)
            {
                base.OnMouseLeave(e);
                _hovered = false;
                _pressed = false;
                Invalidate();
            }

            protected override void OnMouseDown(MouseEventArgs e)
            {
                base.OnMouseDown(e);
                if (e.Button == MouseButtons.Left && Enabled)
                {
                    Focus();
                    _pressed = true;
                    Invalidate();
                }
            }

            protected override void OnMouseUp(MouseEventArgs e)
            {
                base.OnMouseUp(e);
                if (_pressed)
                {
                    _pressed = false;
                    Invalidate();
                }
            }

            protected override void OnKeyDown(KeyEventArgs e)
            {
                base.OnKeyDown(e);
                if (Enabled && (e.KeyCode == Keys.Space || e.KeyCode == Keys.Enter))
                {
                    OnClick(EventArgs.Empty);
                    e.Handled = true;
                }
            }

            protected override void OnGotFocus(EventArgs e)
            {
                base.OnGotFocus(e);
                Invalidate();
            }

            protected override void OnLostFocus(EventArgs e)
            {
                base.OnLostFocus(e);
                Invalidate();
            }

            protected override void OnEnabledChanged(EventArgs e)
            {
                base.OnEnabledChanged(e);
                Cursor = Enabled ? Cursors.Hand : Cursors.Default;
                Invalidate();
            }

            protected override void OnPaint(PaintEventArgs e)
            {
                if (Width <= 2 || Height <= 2) return;
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

                Color bg;
                Color border;
                Color fg;

                if (_kind == ButtonKind.TextLink)
                {
                    bg = _hovered && Enabled ? Theme.SurfaceHoverBg : Color.Transparent;
                    border = Color.Transparent;
                    fg = !Enabled ? Theme.DisabledText : (_hovered ? Theme.HighlightCyan : Theme.BadgeSyncFg);
                }
                else if (!Enabled)
                {
                    bg = Theme.DisabledBg;
                    border = Theme.BorderSubtle;
                    fg = Theme.DisabledText;
                }
                else if (_kind == ButtonKind.Primary)
                {
                    bg = _pressed ? Theme.PrimaryPressed : (_hovered ? Theme.PrimaryHover : Theme.PrimaryNormal);
                    border = bg;
                    fg = Theme.PrimaryText;
                }
                else
                {
                    bg = _pressed ? Theme.SecondaryPressed : (_hovered ? Theme.SecondaryHover : Theme.SecondaryNormal);
                    border = Theme.BorderControl;
                    fg = Theme.TextPrimary;
                }

                float radius = _cornerRadiusPx * _scale;
                RectangleF rect = new RectangleF(0.5f, 0.5f, Width - 2f, Height - 2f);
                using (GraphicsPath path = Theme.CreateRoundedRect(rect, radius))
                {
                    if (bg != Color.Transparent)
                    {
                        using (SolidBrush br = new SolidBrush(bg))
                            g.FillPath(br, path);
                    }
                    if (border != Color.Transparent)
                    {
                        using (Pen pen = new Pen(border, 1f))
                            g.DrawPath(pen, path);
                    }
                    if (Focused && ShowFocusCues)
                    {
                        using (Pen fpen = new Pen(Theme.HighlightCyan, 1f))
                            g.DrawPath(fpen, path);
                    }
                }

                string label = Text ?? string.Empty;
                TextFormatFlags flags = TextFormatFlags.VerticalCenter |
                                        TextFormatFlags.SingleLine |
                                        TextFormatFlags.EndEllipsis |
                                        TextFormatFlags.NoPrefix;

                if (_glyph == ButtonGlyph.None)
                {
                    TextRenderer.DrawText(g, label, Font, ClientRectangle, fg, flags | TextFormatFlags.HorizontalCenter);
                }
                else
                {
                    int iconSize = (int)Math.Round(13 * _scale);
                    int gap = (int)Math.Round(5 * _scale);
                    Size textSize = TextRenderer.MeasureText(g, label, Font, new Size(Width, Height), flags);
                    int contentW = iconSize + gap + textSize.Width;
                    int startX = Math.Max((int)Math.Round(6 * _scale), (Width - contentW) / 2);
                    int iconY = (Height - iconSize) / 2;
                    RectangleF iconRect = new RectangleF(startX, iconY, iconSize, iconSize);

                    if (_glyph == ButtonGlyph.RefreshArc)
                    {
                        Theme.DrawRefreshIcon(g, iconRect, fg);
                    }
                    else if (_glyph == ButtonGlyph.SyncArrows)
                    {
                        Theme.DrawSyncArrowsIcon(g, iconRect, fg);
                    }

                    Rectangle textRect = new Rectangle(startX + iconSize + gap, 0, Math.Max(10, Width - (startX + iconSize + gap) - 4), Height);
                    TextRenderer.DrawText(g, label, Font, textRect, fg, flags | TextFormatFlags.Left);
                }
            }
        }

        private sealed class DarkCheckBox : Control
        {
            private bool _checked;
            private bool _hovered;
            private float _scale = 1f;

            public event EventHandler CheckedChanged;

            public bool Checked
            {
                get { return _checked; }
                set
                {
                    if (_checked != value)
                    {
                        _checked = value;
                        Invalidate();
                        EventHandler handler = CheckedChanged;
                        if (handler != null) handler(this, EventArgs.Empty);
                    }
                }
            }

            public void SetScale(float scale, Font font)
            {
                _scale = scale;
                if (font != null) Font = font;
                Invalidate();
            }

            public DarkCheckBox()
            {
                SetStyle(ControlStyles.AllPaintingInWmPaint |
                         ControlStyles.UserPaint |
                         ControlStyles.OptimizedDoubleBuffer |
                         ControlStyles.ResizeRedraw |
                         ControlStyles.Selectable |
                         ControlStyles.SupportsTransparentBackColor, true);
                BackColor = Color.Transparent;
                TabStop = true;
                Cursor = Cursors.Hand;
            }

            protected override void OnMouseEnter(EventArgs e)
            {
                base.OnMouseEnter(e);
                _hovered = true;
                Invalidate();
            }

            protected override void OnMouseLeave(EventArgs e)
            {
                base.OnMouseLeave(e);
                _hovered = false;
                Invalidate();
            }

            protected override void OnClick(EventArgs e)
            {
                base.OnClick(e);
                if (Enabled)
                {
                    Focus();
                    Checked = !Checked;
                }
            }

            protected override void OnKeyDown(KeyEventArgs e)
            {
                base.OnKeyDown(e);
                if (Enabled && (e.KeyCode == Keys.Space || e.KeyCode == Keys.Enter))
                {
                    Checked = !Checked;
                    e.Handled = true;
                }
            }

            protected override void OnGotFocus(EventArgs e)
            {
                base.OnGotFocus(e);
                Invalidate();
            }

            protected override void OnLostFocus(EventArgs e)
            {
                base.OnLostFocus(e);
                Invalidate();
            }

            protected override void OnPaint(PaintEventArgs e)
            {
                if (Width <= 2 || Height <= 2) return;
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

                int boxSz = (int)Math.Round(16 * _scale);
                int boxY = (Height - boxSz) / 2;
                RectangleF box = new RectangleF(1f, boxY, boxSz, boxSz);

                Color boxBg = _checked
                    ? (_hovered ? Theme.PrimaryHover : Theme.PrimaryNormal)
                    : (_hovered ? Theme.SecondaryHover : Theme.RecessedBg);
                Color boxBorder = _checked
                    ? boxBg
                    : (_hovered ? Theme.HighlightCyan : Theme.BorderControl);

                using (GraphicsPath path = Theme.CreateRoundedRect(box, 3.5f * _scale))
                {
                    using (SolidBrush br = new SolidBrush(boxBg))
                        g.FillPath(br, path);
                    using (Pen pen = new Pen(boxBorder, 1f))
                        g.DrawPath(pen, path);
                }

                if (_checked)
                {
                    PointF p1 = new PointF(box.X + box.Width * 0.22f, box.Y + box.Height * 0.52f);
                    PointF p2 = new PointF(box.X + box.Width * 0.44f, box.Y + box.Height * 0.74f);
                    PointF p3 = new PointF(box.X + box.Width * 0.80f, box.Y + box.Height * 0.28f);
                    using (Pen ckPen = new Pen(Theme.PrimaryText, Math.Max(1.6f, 1.8f * _scale)))
                    {
                        ckPen.StartCap = LineCap.Round;
                        ckPen.EndCap = LineCap.Round;
                        ckPen.LineJoin = LineJoin.Round;
                        g.DrawLines(ckPen, new PointF[] { p1, p2, p3 });
                    }
                }

                int textX = boxSz + (int)Math.Round(8 * _scale);
                Rectangle textRect = new Rectangle(textX, 0, Math.Max(10, Width - textX), Height);
                TextRenderer.DrawText(g, Text ?? string.Empty, Font, textRect,
                    _hovered || _checked ? Theme.TextPrimary : Theme.TextSecondary,
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);

                if (Focused && ShowFocusCues)
                {
                    using (Pen fpen = new Pen(Theme.HighlightCyan, 1f))
                    {
                        fpen.DashStyle = DashStyle.Dot;
                        g.DrawRectangle(fpen, 0, 0, Width - 1, Height - 1);
                    }
                }
            }
        }

        private sealed class ToggleSwitch : Control
        {
            private bool _checked;
            private bool _hovered;

            public event EventHandler CheckedChanged;

            public bool Checked
            {
                get { return _checked; }
                set
                {
                    if (_checked != value)
                    {
                        _checked = value;
                        Invalidate();
                        EventHandler handler = CheckedChanged;
                        if (handler != null) handler(this, EventArgs.Empty);
                    }
                }
            }

            public ToggleSwitch()
            {
                SetStyle(ControlStyles.AllPaintingInWmPaint |
                         ControlStyles.UserPaint |
                         ControlStyles.OptimizedDoubleBuffer |
                         ControlStyles.ResizeRedraw |
                         ControlStyles.Selectable |
                         ControlStyles.SupportsTransparentBackColor, true);
                BackColor = Color.Transparent;
                TabStop = true;
                Cursor = Cursors.Hand;
            }

            protected override void OnMouseEnter(EventArgs e)
            {
                base.OnMouseEnter(e);
                _hovered = true;
                Invalidate();
            }

            protected override void OnMouseLeave(EventArgs e)
            {
                base.OnMouseLeave(e);
                _hovered = false;
                Invalidate();
            }

            protected override void OnClick(EventArgs e)
            {
                base.OnClick(e);
                if (Enabled)
                {
                    Focus();
                    Checked = !Checked;
                }
            }

            protected override void OnKeyDown(KeyEventArgs e)
            {
                base.OnKeyDown(e);
                if (Enabled && (e.KeyCode == Keys.Space || e.KeyCode == Keys.Enter))
                {
                    Checked = !Checked;
                    e.Handled = true;
                }
            }

            protected override void OnGotFocus(EventArgs e)
            {
                base.OnGotFocus(e);
                Invalidate();
            }

            protected override void OnLostFocus(EventArgs e)
            {
                base.OnLostFocus(e);
                Invalidate();
            }

            protected override void OnPaint(PaintEventArgs e)
            {
                if (Width <= 6 || Height <= 6) return;
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;

                float pad = 1.5f;
                RectangleF track = new RectangleF(pad, pad, Width - pad * 2f - 1f, Height - pad * 2f - 1f);
                if (track.Width <= 4f || track.Height <= 4f) return;

                Color trackBg;
                Color knobColor;
                if (!Enabled)
                {
                    trackBg = Theme.DisabledBg;
                    knobColor = Theme.DisabledText;
                }
                else if (_checked)
                {
                    trackBg = _hovered ? Theme.PrimaryHover : Theme.PrimaryNormal;
                    knobColor = Theme.PrimaryText;
                }
                else
                {
                    trackBg = _hovered ? Color.FromArgb(0x41, 0x47, 0x56) : Theme.SecondaryHover;
                    knobColor = Theme.TextSecondary;
                }

                using (GraphicsPath path = Theme.CreateRoundedRect(track, track.Height / 2f))
                {
                    using (SolidBrush br = new SolidBrush(trackBg))
                        g.FillPath(br, path);
                    if (!_checked)
                    {
                        using (Pen pen = new Pen(Theme.BorderControl, 1f))
                            g.DrawPath(pen, path);
                    }
                }

                float inset = Math.Max(2.5f, track.Height * 0.16f);
                float knobSz = Math.Max(4f, track.Height - inset * 2f);
                float knobX = _checked ? (track.Right - inset - knobSz) : (track.Left + inset);
                float knobY = track.Top + inset;
                using (SolidBrush kbr = new SolidBrush(knobColor))
                {
                    g.FillEllipse(kbr, knobX, knobY, knobSz, knobSz);
                }

                if (Focused && ShowFocusCues)
                {
                    RectangleF fRect = new RectangleF(0.5f, 0.5f, Width - 1.5f, Height - 1.5f);
                    using (GraphicsPath fp = Theme.CreateRoundedRect(fRect, fRect.Height / 2f))
                    using (Pen fpen = new Pen(Theme.HighlightCyan, 1f))
                    {
                        g.DrawPath(fpen, fp);
                    }
                }
            }
        }

        private sealed class SegmentedModeSwitch : Control
        {
            private WallpaperMode _mode = WallpaperMode.Sync;
            private int _hoveredSegment = -1;
            private float _scale = 1f;
            private Font _activeFont;
            private Font _inactiveFont;

            public event EventHandler ModeChanged;

            public WallpaperMode Mode
            {
                get { return _mode; }
                set
                {
                    if (_mode != value)
                    {
                        _mode = value;
                        Invalidate();
                        EventHandler handler = ModeChanged;
                        if (handler != null) handler(this, EventArgs.Empty);
                    }
                }
            }

            public void SetScale(float scale, Font activeFont, Font inactiveFont)
            {
                _scale = scale;
                _activeFont = activeFont;
                _inactiveFont = inactiveFont;
                Invalidate();
            }

            public SegmentedModeSwitch()
            {
                SetStyle(ControlStyles.AllPaintingInWmPaint |
                         ControlStyles.UserPaint |
                         ControlStyles.OptimizedDoubleBuffer |
                         ControlStyles.ResizeRedraw |
                         ControlStyles.Selectable |
                         ControlStyles.SupportsTransparentBackColor, true);
                BackColor = Color.Transparent;
                TabStop = true;
                Cursor = Cursors.Hand;
            }

            protected override bool IsInputKey(Keys keyData)
            {
                if (keyData == Keys.Left || keyData == Keys.Right) return true;
                return base.IsInputKey(keyData);
            }

            protected override void OnKeyDown(KeyEventArgs e)
            {
                base.OnKeyDown(e);
                if (e.KeyCode == Keys.Left)
                {
                    Mode = WallpaperMode.Sync;
                    e.Handled = true;
                }
                else if (e.KeyCode == Keys.Right)
                {
                    Mode = WallpaperMode.Independent;
                    e.Handled = true;
                }
                else if (e.KeyCode == Keys.Space || e.KeyCode == Keys.Enter)
                {
                    Mode = (_mode == WallpaperMode.Sync) ? WallpaperMode.Independent : WallpaperMode.Sync;
                    e.Handled = true;
                }
            }

            protected override void OnMouseMove(MouseEventArgs e)
            {
                base.OnMouseMove(e);
                int seg = (e.X < Width / 2) ? 0 : 1;
                if (seg != _hoveredSegment)
                {
                    _hoveredSegment = seg;
                    Invalidate();
                }
            }

            protected override void OnMouseLeave(EventArgs e)
            {
                base.OnMouseLeave(e);
                _hoveredSegment = -1;
                Invalidate();
            }

            protected override void OnMouseDown(MouseEventArgs e)
            {
                base.OnMouseDown(e);
                if (e.Button == MouseButtons.Left)
                {
                    Focus();
                    Mode = (e.X < Width / 2) ? WallpaperMode.Sync : WallpaperMode.Independent;
                }
            }

            protected override void OnGotFocus(EventArgs e)
            {
                base.OnGotFocus(e);
                Invalidate();
            }

            protected override void OnLostFocus(EventArgs e)
            {
                base.OnLostFocus(e);
                Invalidate();
            }

            protected override void OnPaint(PaintEventArgs e)
            {
                if (Width <= 8 || Height <= 8) return;
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

                RectangleF outer = new RectangleF(0.5f, 0.5f, Width - 2f, Height - 2f);
                using (GraphicsPath outerPath = Theme.CreateRoundedRect(outer, 6f * _scale))
                {
                    using (SolidBrush br = new SolidBrush(Theme.RecessedBg))
                        g.FillPath(br, outerPath);
                    using (Pen pen = new Pen(Focused && ShowFocusCues ? Theme.HighlightCyan : Theme.BorderSubtle, 1f))
                        g.DrawPath(pen, outerPath);
                }

                float pad = Math.Max(2f, 3f * _scale);
                float halfW = (Width - pad * 2f) / 2f;
                RectangleF seg0 = new RectangleF(pad, pad, halfW - 1f, Height - pad * 2f);
                RectangleF seg1 = new RectangleF(pad + halfW + 1f, pad, halfW - 1f, Height - pad * 2f);

                DrawSegment(g, seg0, "多屏同步播放", _mode == WallpaperMode.Sync, _hoveredSegment == 0);
                DrawSegment(g, seg1, "分屏独立配置", _mode == WallpaperMode.Independent, _hoveredSegment == 1);
            }

            private void DrawSegment(Graphics g, RectangleF rect, string label, bool active, bool hovered)
            {
                if (active || hovered)
                {
                    Color fill = active
                        ? (hovered ? Theme.PrimaryHover : Theme.PrimaryNormal)
                        : Theme.SurfaceHoverBg;
                    using (GraphicsPath path = Theme.CreateRoundedRect(rect, 4f * _scale))
                    using (SolidBrush br = new SolidBrush(fill))
                    {
                        g.FillPath(br, path);
                    }
                }

                Font f = active ? (_activeFont ?? Font) : (_inactiveFont ?? Font);
                Color fg = active ? Theme.PrimaryText : (hovered ? Theme.TextPrimary : Theme.TextSecondary);
                TextRenderer.DrawText(g, label, f, Rectangle.Round(rect), fg,
                    TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter |
                    TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            }
        }

        private sealed class RecessedPathBox : Control
        {
            private float _scale = 1f;
            private bool _isPlaceholder;

            public bool IsPlaceholder
            {
                get { return _isPlaceholder; }
                set { _isPlaceholder = value; Invalidate(); }
            }

            public void SetScale(float scale, Font font)
            {
                _scale = scale;
                if (font != null) Font = font;
                Invalidate();
            }

            public RecessedPathBox()
            {
                SetStyle(ControlStyles.AllPaintingInWmPaint |
                         ControlStyles.UserPaint |
                         ControlStyles.OptimizedDoubleBuffer |
                         ControlStyles.ResizeRedraw |
                         ControlStyles.SupportsTransparentBackColor, true);
                BackColor = Color.Transparent;
                TabStop = false;
            }

            protected override void OnTextChanged(EventArgs e)
            {
                base.OnTextChanged(e);
                Invalidate();
            }

            protected override void OnPaint(PaintEventArgs e)
            {
                if (Width <= 4 || Height <= 4) return;
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

                RectangleF rect = new RectangleF(0.5f, 0.5f, Width - 2f, Height - 2f);
                using (GraphicsPath path = Theme.CreateRoundedRect(rect, 5f * _scale))
                {
                    using (SolidBrush br = new SolidBrush(Theme.RecessedBg))
                        g.FillPath(br, path);
                    using (Pen pen = new Pen(Theme.BorderSubtle, 1f))
                        g.DrawPath(pen, path);
                }

                int padX = (int)Math.Round(10 * _scale);
                Rectangle textRect = new Rectangle(padX, 0, Math.Max(10, Width - padX * 2), Height);
                TextRenderer.DrawText(g, Text ?? string.Empty, Font, textRect,
                    _isPlaceholder ? Theme.TextMuted : Theme.TextPrimary,
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter |
                    TextFormatFlags.SingleLine | TextFormatFlags.PathEllipsis | TextFormatFlags.NoPrefix);
            }
        }

        private sealed class MonitorTopologyCanvas : Control
        {
            private IList<MonitorInfoItem> _monitors = new List<MonitorInfoItem>();
            private MultiScreenConfigSnapshot _config;
            private string _selectedDeviceName;
            private int _hoveredIndex = -1;
            private readonly List<RectangleF> _monitorRects = new List<RectangleF>();
            private float _scale = 1f;
            private FontSet _fonts;

            public event EventHandler<string> SelectedMonitorChanged;
            public event EventHandler<string> MonitorToggleRequested;

            public string SelectedDeviceName
            {
                get { return _selectedDeviceName; }
                set
                {
                    if (!string.Equals(_selectedDeviceName, value, StringComparison.OrdinalIgnoreCase))
                    {
                        _selectedDeviceName = value;
                        Invalidate();
                    }
                }
            }

            public MonitorTopologyCanvas(FontSet fonts)
            {
                _fonts = fonts;
                SetStyle(ControlStyles.AllPaintingInWmPaint |
                         ControlStyles.UserPaint |
                         ControlStyles.OptimizedDoubleBuffer |
                         ControlStyles.ResizeRedraw |
                         ControlStyles.Selectable, true);
                TabStop = true;
            }

            public void UpdateData(IList<MonitorInfoItem> monitors, MultiScreenConfigSnapshot config, string selectedDeviceName, float scale)
            {
                _monitors = monitors ?? new List<MonitorInfoItem>();
                _config = config;
                _selectedDeviceName = selectedDeviceName;
                _scale = scale;
                RecomputeRects();
                Invalidate();
            }

            private int S(int px)
            {
                return (int)Math.Round(px * _scale);
            }

            protected override void OnResize(EventArgs e)
            {
                base.OnResize(e);
                RecomputeRects();
            }

            protected override bool IsInputKey(Keys keyData)
            {
                if (keyData == Keys.Left || keyData == Keys.Right ||
                    keyData == Keys.Up || keyData == Keys.Down ||
                    keyData == Keys.Home || keyData == Keys.End ||
                    keyData == Keys.Space)
                {
                    return true;
                }
                return base.IsInputKey(keyData);
            }

            protected override void OnKeyDown(KeyEventArgs e)
            {
                base.OnKeyDown(e);
                if (_monitors == null || _monitors.Count == 0) return;

                if (e.KeyCode == Keys.Space)
                {
                    if (!string.IsNullOrEmpty(_selectedDeviceName))
                    {
                        EventHandler<string> toggleHandler = MonitorToggleRequested;
                        if (toggleHandler != null) toggleHandler(this, _selectedDeviceName);
                        e.Handled = true;
                    }
                    return;
                }

                int currentIndex = FindSelectedIndex();
                int nextIndex = currentIndex;

                if (e.KeyCode == Keys.Left || e.KeyCode == Keys.Up)
                {
                    nextIndex = (currentIndex <= 0) ? (_monitors.Count - 1) : (currentIndex - 1);
                }
                else if (e.KeyCode == Keys.Right || e.KeyCode == Keys.Down)
                {
                    nextIndex = (currentIndex < 0 || currentIndex >= _monitors.Count - 1) ? 0 : (currentIndex + 1);
                }
                else if (e.KeyCode == Keys.Home)
                {
                    nextIndex = 0;
                }
                else if (e.KeyCode == Keys.End)
                {
                    nextIndex = _monitors.Count - 1;
                }
                else
                {
                    return;
                }

                if (nextIndex >= 0 && nextIndex < _monitors.Count)
                {
                    SelectByIndex(nextIndex);
                    e.Handled = true;
                }
            }

            protected override void OnMouseMove(MouseEventArgs e)
            {
                base.OnMouseMove(e);
                int hit = HitTest(e.Location);
                if (hit != _hoveredIndex)
                {
                    _hoveredIndex = hit;
                    Cursor = (hit >= 0) ? Cursors.Hand : Cursors.Default;
                    Invalidate();
                }
            }

            protected override void OnMouseLeave(EventArgs e)
            {
                base.OnMouseLeave(e);
                if (_hoveredIndex != -1)
                {
                    _hoveredIndex = -1;
                    Cursor = Cursors.Default;
                    Invalidate();
                }
            }

            protected override void OnMouseDown(MouseEventArgs e)
            {
                base.OnMouseDown(e);
                if (e.Button == MouseButtons.Left)
                {
                    Focus();
                    int hit = HitTest(e.Location);
                    if (hit >= 0 && hit < _monitors.Count)
                    {
                        SelectByIndex(hit);
                    }
                }
            }

            protected override void OnGotFocus(EventArgs e)
            {
                base.OnGotFocus(e);
                Invalidate();
            }

            protected override void OnLostFocus(EventArgs e)
            {
                base.OnLostFocus(e);
                Invalidate();
            }

            private int FindSelectedIndex()
            {
                if (_monitors == null || string.IsNullOrEmpty(_selectedDeviceName)) return -1;
                for (int i = 0; i < _monitors.Count; i++)
                {
                    if (string.Equals(_monitors[i].DeviceName, _selectedDeviceName, StringComparison.OrdinalIgnoreCase))
                        return i;
                }
                return -1;
            }

            private void SelectByIndex(int index)
            {
                if (index < 0 || index >= _monitors.Count) return;
                string dev = _monitors[index].DeviceName;
                if (!string.Equals(_selectedDeviceName, dev, StringComparison.OrdinalIgnoreCase))
                {
                    _selectedDeviceName = dev;
                    Invalidate();
                    EventHandler<string> handler = SelectedMonitorChanged;
                    if (handler != null) handler(this, dev);
                }
            }

            private int HitTest(Point pt)
            {
                for (int i = _monitorRects.Count - 1; i >= 0; i--)
                {
                    if (_monitorRects[i].Contains(pt)) return i;
                }
                return -1;
            }

            private void RecomputeRects()
            {
                _monitorRects.Clear();
                if (_monitors == null || _monitors.Count == 0 || Width <= 32 || Height <= 48) return;

                int minL = int.MaxValue;
                int minT = int.MaxValue;
                int maxR = int.MinValue;
                int maxB = int.MinValue;

                for (int i = 0; i < _monitors.Count; i++)
                {
                    Native.RECT b = _monitors[i].Bounds;
                    if (b.Left < minL) minL = b.Left;
                    if (b.Top < minT) minT = b.Top;
                    if (b.Right > maxR) maxR = b.Right;
                    if (b.Bottom > maxB) maxB = b.Bottom;
                }

                float unionW = Math.Max(1f, (float)(maxR - minL));
                float unionH = Math.Max(1f, (float)(maxB - minT));

                float topBarH = S(28);
                float pad = S(16);
                float availW = Math.Max(40f, Width - pad * 2f);
                float availH = Math.Max(40f, Height - topBarH - pad * 2f);

                float k = Math.Min(availW / unionW, availH / unionH);
                float drawnW = unionW * k;
                float drawnH = unionH * k;
                float offsetX = (Width - drawnW) / 2f;
                float offsetY = topBarH + pad + (availH - drawnH) / 2f;

                float seamInset = S(2);
                for (int i = 0; i < _monitors.Count; i++)
                {
                    Native.RECT b = _monitors[i].Bounds;
                    float x = offsetX + (b.Left - minL) * k + seamInset;
                    float y = offsetY + (b.Top - minT) * k + seamInset;
                    float w = Math.Max(S(16), b.Width * k - seamInset * 2f);
                    float h = Math.Max(S(16), b.Height * k - seamInset * 2f);
                    _monitorRects.Add(new RectangleF(x, y, w, h));
                }
            }

            protected override void OnPaint(PaintEventArgs e)
            {
                if (Width <= 8 || Height <= 8 || _fonts == null || _fonts.Body == null) return;
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

                RectangleF outer = new RectangleF(0.5f, 0.5f, Width - 2f, Height - 2f);
                using (GraphicsPath outerPath = Theme.CreateRoundedRect(outer, S(8)))
                {
                    using (SolidBrush br = new SolidBrush(Theme.SurfaceBg))
                        g.FillPath(br, outerPath);
                    using (Pen pen = new Pen(Theme.BorderSubtle, 1f))
                        g.DrawPath(pen, outerPath);
                }

                // Top bar inside canvas
                int topBarH = S(28);
                int padX = S(12);
                using (Pen divPen = new Pen(Theme.BorderSubtle, 1f))
                {
                    g.DrawLine(divPen, 1, topBarH, Width - 2, topBarH);
                }

                // Left title + hint
                string title = "显示器拓扑预览";
                Size titleSz = TextRenderer.MeasureText(g, title, _fonts.Section, new Size(S(200), topBarH), TextFormatFlags.NoPrefix);
                TextRenderer.DrawText(g, title, _fonts.Section, new Rectangle(padX, 0, titleSz.Width + 4, topBarH),
                    Theme.TextPrimary, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);

                int legendW = S(110);
                int hintX = padX + titleSz.Width + S(8);
                int hintW = Math.Max(0, Width - padX - legendW - hintX);
                if (hintW > S(40))
                {
                    TextRenderer.DrawText(g, "按真实物理坐标比例缩放 · 点击选择屏幕", _fonts.Caption,
                        new Rectangle(hintX, 0, hintW, topBarH), Theme.TextMuted,
                        TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                }

                // Right legend: green dot 启用, gray dot 停用
                int dotSz = S(7);
                int rightX = Width - padX;
                DrawLegendItem(g, ref rightX, topBarH, dotSz, Theme.DisabledDot, "停用");
                rightX -= S(10);
                DrawLegendItem(g, ref rightX, topBarH, dotSz, Theme.ActiveDot, "启用");

                // Viewport background inset
                RectangleF viewport = new RectangleF(S(8), topBarH + S(6), Width - S(16), Height - topBarH - S(12));
                if (viewport.Width > 8f && viewport.Height > 8f)
                {
                    using (GraphicsPath vpPath = Theme.CreateRoundedRect(viewport, S(6)))
                    using (SolidBrush vbr = new SolidBrush(Theme.RecessedBg))
                    {
                        g.FillPath(vbr, vpPath);
                    }
                }

                if (_monitors == null || _monitors.Count == 0)
                {
                    TextRenderer.DrawText(g, "未检测到可用显示器，请点击底部「刷新显示器」", _fonts.Body,
                        Rectangle.Round(viewport), Theme.TextMuted,
                        TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);
                }
                else
                {
                    if (_monitorRects.Count != _monitors.Count) RecomputeRects();
                    for (int i = 0; i < _monitors.Count; i++)
                    {
                        DrawMonitorTile(g, _monitors[i], _monitorRects[i], i);
                    }
                }

                // Keyboard focus ring on inner edge
                if (Focused && ShowFocusCues)
                {
                    RectangleF focusRect = new RectangleF(1.5f, 1.5f, Width - 4f, Height - 4f);
                    using (GraphicsPath fp = Theme.CreateRoundedRect(focusRect, S(7)))
                    using (Pen fpen = new Pen(Theme.HighlightCyan, 1f))
                    {
                        g.DrawPath(fpen, fp);
                    }
                }
            }

            private void DrawLegendItem(Graphics g, ref int rightX, int barH, int dotSz, Color dotColor, string text)
            {
                Size sz = TextRenderer.MeasureText(g, text, _fonts.Caption, new Size(S(60), barH), TextFormatFlags.NoPrefix);
                int textLeft = rightX - sz.Width;
                TextRenderer.DrawText(g, text, _fonts.Caption, new Rectangle(textLeft, 0, sz.Width, barH),
                    Theme.TextSecondary, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);

                int dotX = textLeft - dotSz - S(4);
                int dotY = (barH - dotSz) / 2;
                using (SolidBrush br = new SolidBrush(dotColor))
                {
                    g.FillEllipse(br, dotX, dotY, dotSz, dotSz);
                }
                rightX = dotX;
            }

            private void DrawMonitorTile(Graphics g, MonitorInfoItem mon, RectangleF rect, int index)
            {
                bool isSelected = string.Equals(mon.DeviceName, _selectedDeviceName, StringComparison.OrdinalIgnoreCase);
                bool isHovered = (index == _hoveredIndex);
                bool effectiveEnabled = IsMonitorEffectivelyEnabled(mon);

                Color fill;
                Color border;
                float borderW;

                if (!effectiveEnabled)
                {
                    fill = Theme.TileDisabledBg;
                    border = isSelected ? Theme.HighlightCyan : Theme.TileDisabledBorder;
                    borderW = isSelected ? Math.Max(1.5f, S(2)) : 1f;
                }
                else if (isSelected)
                {
                    fill = Theme.TileSelectedBg;
                    border = Theme.HighlightCyan;
                    borderW = Math.Max(1.5f, S(2));
                }
                else if (isHovered)
                {
                    fill = Theme.TileEnabledHoverBg;
                    border = Theme.TileEnabledHoverBorder;
                    borderW = 1.5f;
                }
                else
                {
                    fill = Theme.TileEnabledBg;
                    border = Theme.TileEnabledBorder;
                    borderW = 1.5f;
                }

                float radius = S(5);

                // Outer 1px translucent glow when enabled + selected
                if (effectiveEnabled && isSelected)
                {
                    RectangleF glowRect = new RectangleF(rect.X - 1.5f, rect.Y - 1.5f, rect.Width + 3f, rect.Height + 3f);
                    using (GraphicsPath gp = Theme.CreateRoundedRect(glowRect, radius + 1.5f))
                    using (Pen gpen = new Pen(Theme.HighlightGlow, 2f))
                    {
                        g.DrawPath(gpen, gp);
                    }
                }

                using (GraphicsPath tilePath = Theme.CreateRoundedRect(rect, radius))
                {
                    using (SolidBrush br = new SolidBrush(fill))
                        g.FillPath(br, tilePath);
                    using (Pen pen = new Pen(border, borderW))
                        g.DrawPath(pen, tilePath);

                    // Clip interior text to tile
                    GraphicsState saved = g.Save();
                    g.SetClip(tilePath);

                    int pad = S(8);
                    Rectangle inner = new Rectangle(
                        (int)Math.Round(rect.X) + pad,
                        (int)Math.Round(rect.Y) + pad - S(2),
                        Math.Max(10, (int)Math.Round(rect.Width) - pad * 2),
                        Math.Max(10, (int)Math.Round(rect.Height) - pad * 2 + S(2)));

                    // Top-left: DisplayNumber
                    string numText = mon.DisplayNumber.ToString();
                    Size numSz = TextRenderer.MeasureText(g, numText, _fonts.CanvasIndex, new Size(S(48), S(26)), TextFormatFlags.NoPrefix);
                    TextRenderer.DrawText(g, numText, _fonts.CanvasIndex,
                        new Rectangle(inner.X, inner.Y, numSz.Width + 2, S(24)),
                        effectiveEnabled ? Theme.TextPrimary : Theme.TextMuted,
                        TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);

                    // Primary badge right next to number
                    int leftUsed = inner.X + numSz.Width + S(4);
                    if (mon.IsPrimary && inner.Width > S(84))
                    {
                        int priW = S(32);
                        int priH = S(17);
                        RectangleF priRect = new RectangleF(leftUsed, inner.Y + S(3), priW, priH);
                        Theme.DrawBadge(g, _fonts.Caption, "主屏", priRect, S(3), Theme.BadgePrimaryBg, Theme.BadgePrimaryFg);
                        leftUsed += priW + S(4);
                    }

                    // Top-right: Status badge
                    string statusText;
                    Color statusBg;
                    Color statusFg;
                    if (!effectiveEnabled)
                    {
                        statusText = "已停用";
                        statusBg = Theme.BadgeOffBg;
                        statusFg = Theme.BadgeOffFg;
                    }
                    else if (_config != null && _config.Mode == WallpaperMode.Independent)
                    {
                        string custom = GetCustomVideoPath(mon.DeviceName);
                        if (!string.IsNullOrEmpty(custom))
                        {
                            statusText = "独立";
                            statusBg = Theme.BadgeIndepBg;
                            statusFg = Theme.BadgeIndepFg;
                        }
                        else
                        {
                            statusText = "跟随默认";
                            statusBg = Theme.BadgeDefaultBg;
                            statusFg = Theme.BadgeDefaultFg;
                        }
                    }
                    else
                    {
                        statusText = "同步";
                        statusBg = Theme.BadgeSyncBg;
                        statusFg = Theme.BadgeSyncFg;
                    }

                    Size stSz = TextRenderer.MeasureText(g, statusText, _fonts.Caption, new Size(S(80), S(20)), TextFormatFlags.NoPrefix);
                    int stW = Math.Min(Math.Max(0, inner.Right - leftUsed), stSz.Width + S(8));
                    if (stW >= S(26))
                    {
                        RectangleF stRect = new RectangleF(inner.Right - stW, inner.Y + S(3), stW, S(17));
                        Theme.DrawBadge(g, _fonts.Caption, statusText, stRect, S(3), statusBg, statusFg);
                    }

                    // Middle: Resolution (hidden if tile height < S(74) to prevent overlap with filename)
                    if (rect.Height >= S(74))
                    {
                        string resText = string.Format("{0} x {1}", mon.Bounds.Width, mon.Bounds.Height);
                        Rectangle resRect = new Rectangle(inner.X, inner.Y + S(26), inner.Width, S(16));
                        TextRenderer.DrawText(g, resText, _fonts.Caption, resRect,
                            effectiveEnabled ? Theme.TextSecondary : Theme.TextMuted,
                            TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                    }

                    // Bottom single line: effective video filename
                    if (rect.Height >= S(54))
                    {
                        string fileText = GetEffectiveVideoDisplayName(mon, effectiveEnabled);
                        Rectangle fileRect = new Rectangle(inner.X, inner.Bottom - S(16), inner.Width, S(16));
                        TextRenderer.DrawText(g, fileText, _fonts.Caption, fileRect,
                            effectiveEnabled ? Theme.TextPrimary : Theme.TextMuted,
                            TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                    }

                    g.Restore(saved);
                }
            }

            private bool IsMonitorConfigEnabled(MonitorInfoItem mon)
            {
                if (_config == null || _config.Monitors == null) return true;
                MonitorConfigEntry entry;
                if (_config.Monitors.TryGetValue(mon.DeviceName, out entry) && entry != null)
                    return entry.Enabled;
                return true;
            }

            private bool IsMonitorEffectivelyEnabled(MonitorInfoItem mon)
            {
                if (_config != null && _config.PrimaryOnly && !mon.IsPrimary) return false;
                return IsMonitorConfigEnabled(mon);
            }

            private string GetCustomVideoPath(string deviceName)
            {
                if (_config == null || _config.Monitors == null) return string.Empty;
                MonitorConfigEntry entry;
                if (_config.Monitors.TryGetValue(deviceName, out entry) && entry != null)
                    return entry.VideoPath ?? string.Empty;
                return string.Empty;
            }

            private string GetEffectiveVideoDisplayName(MonitorInfoItem mon, bool effectiveEnabled)
            {
                if (!effectiveEnabled) return "已停用";
                if (_config == null) return "未指定视频";

                string path = _config.SyncVideoPath ?? string.Empty;
                if (_config.Mode == WallpaperMode.Independent)
                {
                    string custom = GetCustomVideoPath(mon.DeviceName);
                    if (!string.IsNullOrEmpty(custom)) path = custom;
                }

                if (string.IsNullOrEmpty(path)) return "未指定视频";
                try { return Path.GetFileName(path); }
                catch { return path; }
            }
        }

        private sealed class MonitorCardControl : Panel
        {
            private readonly MonitorInfoItem _monitor;
            private readonly FontSet _fonts;
            private readonly ToolTip _toolTip;
            private readonly ToggleSwitch _toggle;
            private readonly StyledButton _btnChooseVideo;
            private readonly StyledButton _btnFollowDefault;
            private readonly StyledButton _btnApplyAll;

            private bool _selected;
            private bool _hovered;
            private WallpaperMode _mode;
            private bool _primaryOnly;
            private string _syncVideoPath = string.Empty;
            private string _customVideoPath = string.Empty;
            private bool _suppressToggleEvent;
            private float _scale = 1f;

            public string DeviceName { get { return _monitor.DeviceName; } }

            public event EventHandler CardSelected;
            public event EventHandler<bool> EnabledToggled;
            public event EventHandler ChooseVideoClicked;
            public event EventHandler FollowDefaultClicked;
            public event EventHandler ApplyToAllClicked;

            public MonitorCardControl(MonitorInfoItem monitor, FontSet fonts, ToolTip toolTip)
            {
                _monitor = monitor;
                _fonts = fonts;
                _toolTip = toolTip;

                SetStyle(ControlStyles.AllPaintingInWmPaint |
                         ControlStyles.UserPaint |
                         ControlStyles.OptimizedDoubleBuffer |
                         ControlStyles.ResizeRedraw, true);
                DoubleBuffered = true;
                BackColor = Theme.WindowBg;

                _toggle = new ToggleSwitch();
                _toggle.CheckedChanged += OnToggleCheckedChanged;

                _btnChooseVideo = new StyledButton();
                _btnChooseVideo.Text = "选择视频...";
                _btnChooseVideo.Kind = ButtonKind.Secondary;
                _btnChooseVideo.Click += delegate { Raise(ChooseVideoClicked); };

                _btnFollowDefault = new StyledButton();
                _btnFollowDefault.Text = "跟随默认";
                _btnFollowDefault.Kind = ButtonKind.Secondary;
                _btnFollowDefault.Click += delegate { Raise(FollowDefaultClicked); };

                _btnApplyAll = new StyledButton();
                _btnApplyAll.Text = "应用到全部";
                _btnApplyAll.Kind = ButtonKind.Secondary;
                _btnApplyAll.Click += delegate { Raise(ApplyToAllClicked); };

                Controls.Add(_toggle);
                Controls.Add(_btnChooseVideo);
                Controls.Add(_btnFollowDefault);
                Controls.Add(_btnApplyAll);

                EventHandler hoverCheck = delegate { UpdateHoverState(); };
                MouseEnter += hoverCheck;
                MouseLeave += hoverCheck;
                _toggle.MouseEnter += hoverCheck;
                _toggle.MouseLeave += hoverCheck;
                _btnChooseVideo.MouseEnter += hoverCheck;
                _btnChooseVideo.MouseLeave += hoverCheck;
                _btnFollowDefault.MouseEnter += hoverCheck;
                _btnFollowDefault.MouseLeave += hoverCheck;
                _btnApplyAll.MouseEnter += hoverCheck;
                _btnApplyAll.MouseLeave += hoverCheck;
                MouseDown += OnCardMouseDown;
            }

            private void UpdateHoverState()
            {
                if (!IsHandleCreated) return;
                bool nowHovered = ClientRectangle.Contains(PointToClient(Cursor.Position));
                if (nowHovered != _hovered)
                {
                    _hovered = nowHovered;
                    Invalidate(true);
                }
            }

            private int S(int px)
            {
                return (int)Math.Round(px * _scale);
            }

            private void Raise(EventHandler handler)
            {
                if (handler != null) handler(this, EventArgs.Empty);
            }

            private void OnCardMouseDown(object sender, MouseEventArgs e)
            {
                if (e.Button == MouseButtons.Left)
                {
                    Raise(CardSelected);
                }
            }

            private void OnToggleCheckedChanged(object sender, EventArgs e)
            {
                if (_suppressToggleEvent) return;
                EventHandler<bool> handler = EnabledToggled;
                if (handler != null) handler(this, _toggle.Checked);
            }

            public void UpdateState(
                WallpaperMode mode,
                bool primaryOnly,
                string syncVideoPath,
                bool enabled,
                string customVideoPath,
                bool selected,
                float scale)
            {
                _mode = mode;
                _primaryOnly = primaryOnly;
                _syncVideoPath = syncVideoPath ?? string.Empty;
                _customVideoPath = customVideoPath ?? string.Empty;
                _selected = selected;
                _scale = scale;

                _suppressToggleEvent = true;
                _toggle.Checked = enabled;
                _suppressToggleEvent = false;

                bool indep = (_mode == WallpaperMode.Independent);
                _btnChooseVideo.Visible = indep;
                _btnFollowDefault.Visible = indep;
                _btnApplyAll.Visible = indep;

                _btnChooseVideo.SetScale(_scale, _fonts.Body);
                _btnFollowDefault.SetScale(_scale, _fonts.Body);
                _btnApplyAll.SetScale(_scale, _fonts.Body);

                bool hasCustom = !string.IsNullOrEmpty(_customVideoPath);
                string effectiveVideo = hasCustom ? _customVideoPath : _syncVideoPath;
                _btnFollowDefault.Enabled = hasCustom;
                _btnApplyAll.Enabled = !string.IsNullOrEmpty(effectiveVideo);

                int targetH = S(68);
                if (Height != targetH) Height = targetH;

                if (_toolTip != null)
                {
                    _toolTip.SetToolTip(this, string.IsNullOrEmpty(effectiveVideo) ? "未指定视频" : effectiveVideo);
                }

                LayoutChildren();
                Invalidate(true);
            }

            public void LayoutChildren()
            {
                if (Width <= 10 || Height <= 10) return;

                // Left area (S(48) wide): Toggle S(36) x S(20)
                int toggleW = S(36);
                int toggleH = S(20);
                int leftAreaW = S(48);
                _toggle.Bounds = new Rectangle(
                    (leftAreaW - toggleW) / 2 + S(4),
                    (Height - toggleH) / 2,
                    toggleW,
                    toggleH);

                if (_mode == WallpaperMode.Independent)
                {
                    int btnH = S(28);
                    int btnY = (Height - btnH) / 2;
                    int gap = S(6);
                    int padRight = S(12);

                    int wAll = S(84);
                    int wDef = S(72);
                    int wChoose = S(84);

                    int rx = Width - padRight;
                    _btnApplyAll.Bounds = new Rectangle(rx - wAll, btnY, wAll, btnH);
                    rx -= (wAll + gap);
                    _btnFollowDefault.Bounds = new Rectangle(rx - wDef, btnY, wDef, btnH);
                    rx -= (wDef + gap);
                    _btnChooseVideo.Bounds = new Rectangle(rx - wChoose, btnY, wChoose, btnH);
                }
            }

            protected override void OnResize(EventArgs e)
            {
                base.OnResize(e);
                LayoutChildren();
            }

            protected override void OnPaint(PaintEventArgs e)
            {
                if (Width <= 8 || Height <= 8 || _fonts == null || _fonts.Body == null) return;
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

                bool blockedByPrimaryOnly = (_primaryOnly && !_monitor.IsPrimary);
                bool effectiveEnabled = _toggle.Checked && !blockedByPrimaryOnly;

                Color fill = _selected ? Theme.SelectedRowBg : (_hovered ? Theme.SurfaceHoverBg : Theme.SurfaceBg);
                Color border = _selected ? Theme.BorderSelectedRow : Theme.BorderSubtle;

                RectangleF cardRect = new RectangleF(0.5f, 0.5f, Width - 2f, Height - 2f);
                using (GraphicsPath path = Theme.CreateRoundedRect(cardRect, S(6)))
                {
                    using (SolidBrush br = new SolidBrush(fill))
                        g.FillPath(br, path);
                    using (Pen pen = new Pen(border, 1f))
                        g.DrawPath(pen, path);

                    // Left vertical selection indicator bar (S(3) wide #4CC2FF)
                    if (_selected)
                    {
                        GraphicsState saved = g.Save();
                        g.SetClip(path);
                        using (SolidBrush indBr = new SolidBrush(Theme.HighlightCyan))
                        {
                            g.FillRectangle(indBr, 0f, 0f, Math.Max(2f, S(3)), Height);
                        }
                        g.Restore(saved);
                    }
                }

                // Right area width
                int rightLimit;
                if (_mode == WallpaperMode.Independent)
                {
                    rightLimit = _btnChooseVideo.Left - S(10);
                }
                else
                {
                    int syncLabelW = S(96);
                    int padRight = S(12);
                    Rectangle syncLabelRect = new Rectangle(Width - padRight - syncLabelW, 0, syncLabelW, Height);
                    TextRenderer.DrawText(g, "统一同步控制", _fonts.Caption, syncLabelRect, Theme.TextMuted,
                        TextFormatFlags.Right | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);
                    rightLimit = syncLabelRect.Left - S(10);
                }

                int midLeft = S(56);
                int midW = Math.Max(S(60), rightLimit - midLeft);

                // Row 1 (top half): #N + FriendlyName + [主屏] + [PositionTag] + Resolution
                int row1Y = S(10);
                int row1H = S(22);
                int cx = midLeft;

                string idxText = "#" + _monitor.DisplayNumber.ToString();
                Size idxSz = TextRenderer.MeasureText(g, idxText, _fonts.Section, new Size(S(40), row1H), TextFormatFlags.NoPrefix);
                TextRenderer.DrawText(g, idxText, _fonts.Section, new Rectangle(cx, row1Y, idxSz.Width + 2, row1H),
                    effectiveEnabled ? Theme.HighlightCyan : Theme.TextMuted,
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);
                cx += idxSz.Width + S(5);

                string friendly = !string.IsNullOrEmpty(_monitor.FriendlyName)
                    ? _monitor.FriendlyName
                    : (!string.IsNullOrEmpty(_monitor.DisplayLabel) ? _monitor.DisplayLabel : _monitor.DeviceName);

                // Measure badges + resolution to keep friendly name neatly ellipsized without clipping
                int badgesReserve = 0;
                int priW = _monitor.IsPrimary ? S(34) : 0;
                if (priW > 0) badgesReserve += priW + S(5);

                string posTag = _monitor.PositionTag ?? string.Empty;
                int posW = 0;
                if (!string.IsNullOrEmpty(posTag))
                {
                    posW = TextRenderer.MeasureText(g, posTag, _fonts.Caption, new Size(S(80), row1H), TextFormatFlags.NoPrefix).Width + S(10);
                    badgesReserve += posW + S(5);
                }

                string resText = string.Format("{0}x{1}", _monitor.Bounds.Width, _monitor.Bounds.Height);
                int resW = TextRenderer.MeasureText(g, resText, _fonts.Caption, new Size(S(100), row1H), TextFormatFlags.NoPrefix).Width + S(4);
                badgesReserve += resW + S(4);

                int maxNameW = Math.Max(S(48), rightLimit - cx - badgesReserve);
                Size nameSz = TextRenderer.MeasureText(g, friendly, _fonts.Section, new Size(maxNameW, row1H), TextFormatFlags.NoPrefix);
                int drawNameW = Math.Min(maxNameW, nameSz.Width + 2);
                TextRenderer.DrawText(g, friendly, _fonts.Section, new Rectangle(cx, row1Y, drawNameW, row1H),
                    effectiveEnabled ? Theme.TextPrimary : Theme.TextSecondary,
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                cx += drawNameW + S(6);

                if (_monitor.IsPrimary && cx + priW <= rightLimit)
                {
                    RectangleF priRect = new RectangleF(cx, row1Y + S(2), priW, S(18));
                    Theme.DrawBadge(g, _fonts.Caption, "主屏", priRect, S(3), Theme.BadgePrimaryBg, Theme.BadgePrimaryFg);
                    cx += priW + S(5);
                }

                if (posW > 0 && cx + posW <= rightLimit)
                {
                    RectangleF posRect = new RectangleF(cx, row1Y + S(2), posW, S(18));
                    Theme.DrawBadge(g, _fonts.Caption, posTag, posRect, S(3), Theme.BadgeDefaultBg, Theme.BadgeDefaultFg);
                    cx += posW + S(5);
                }

                if (cx + S(30) < rightLimit)
                {
                    TextRenderer.DrawText(g, resText, _fonts.Caption,
                        new Rectangle(cx, row1Y, Math.Max(10, rightLimit - cx), row1H),
                        Theme.TextSecondary,
                        TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                }

                // Row 2 (bottom half): Status badge + video path (or disabled text)
                int row2Y = S(36);
                int row2H = S(22);

                if (!effectiveEnabled)
                {
                    string offMsg = blockedByPrimaryOnly
                        ? "受「仅主显示器播放」限制，副屏壁纸已暂停"
                        : "动态壁纸已关闭（还原系统静态壁纸）";
                    TextRenderer.DrawText(g, offMsg, _fonts.Caption, new Rectangle(midLeft, row2Y, midW, row2H),
                        blockedByPrimaryOnly ? Theme.WarningFg : Theme.TextMuted,
                        TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                }
                else
                {
                    string tagText;
                    Color tagBg;
                    Color tagFg;
                    string pathToShow;

                    if (_mode == WallpaperMode.Sync)
                    {
                        tagText = "同步";
                        tagBg = Theme.BadgeSyncBg;
                        tagFg = Theme.BadgeSyncFg;
                        pathToShow = _syncVideoPath;
                    }
                    else if (!string.IsNullOrEmpty(_customVideoPath))
                    {
                        tagText = "独立";
                        tagBg = Theme.BadgeIndepBg;
                        tagFg = Theme.BadgeIndepFg;
                        pathToShow = _customVideoPath;
                    }
                    else
                    {
                        tagText = "跟随默认";
                        tagBg = Theme.BadgeDefaultBg;
                        tagFg = Theme.BadgeDefaultFg;
                        pathToShow = _syncVideoPath;
                    }

                    Size tagSz = TextRenderer.MeasureText(g, tagText, _fonts.Caption, new Size(S(80), row2H), TextFormatFlags.NoPrefix);
                    int tagW = tagSz.Width + S(10);
                    RectangleF tagRect = new RectangleF(midLeft, row2Y + S(2), tagW, S(18));
                    Theme.DrawBadge(g, _fonts.Caption, tagText, tagRect, S(3), tagBg, tagFg);

                    int pathX = midLeft + tagW + S(6);
                    int pathW = Math.Max(S(20), rightLimit - pathX);
                    bool empty = string.IsNullOrEmpty(pathToShow);
                    TextRenderer.DrawText(g, empty ? "未指定视频" : pathToShow, _fonts.Body,
                        new Rectangle(pathX, row2Y, pathW, row2H),
                        empty ? Theme.TextMuted : Theme.TextSecondary,
                        TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.PathEllipsis | TextFormatFlags.NoPrefix);
                }
            }
        }

        // ---- Form state ----
        private IList<MonitorInfoItem> _monitors;
        private readonly MultiScreenConfigSnapshot _workingConfig;
        private readonly Action<MultiScreenConfigSnapshot> _onApply;
        private readonly Action _onResyncNow;
        private readonly Func<IList<MonitorInfoItem>> _onRefreshMonitors;

        private string _selectedDeviceName;
        private bool _isDirty;
        private bool _suppressPrimaryCheck;
        private float _scale = 1f;
        private readonly FontSet _fonts = new FontSet();
        private readonly ToolTip _toolTip;
        private readonly List<MonitorCardControl> _monitorCards = new List<MonitorCardControl>();
        private Timer _resyncFeedbackTimer;

        // UI controls
        private DoubleBufferedPanel _primaryBanner;
        private StyledButton _btnDisablePrimaryOnly;

        private MonitorTopologyCanvas _canvas;

        private DoubleBufferedPanel _modeBarPanel;
        private SegmentedModeSwitch _modeSwitch;
        private RecessedPathBox _syncVideoPathBox;
        private StyledButton _btnSelectGlobalVideo;
        private StyledButton _btnSecondaryGlobalAction;

        private DoubleBufferedPanel _listHeaderPanel;
        private StyledButton _btnEnableAll;
        private DoubleBufferedPanel _monitorListScroll;

        private DoubleBufferedPanel _footerPanel;
        private StyledButton _btnRefreshMonitors;
        private DarkCheckBox _chkPrimaryOnly;
        private StyledButton _btnApply;
        private StyledButton _btnOk;
        private StyledButton _btnCancel;

        public MultiScreenSettingsForm(
            IList<MonitorInfoItem> monitors,
            MultiScreenConfigSnapshot initialConfig,
            Action<MultiScreenConfigSnapshot> onApply,
            Action onResyncNow,
            Func<IList<MonitorInfoItem>> onRefreshMonitors)
        {
            _monitors = monitors != null ? new List<MonitorInfoItem>(monitors) : new List<MonitorInfoItem>();
            _workingConfig = (initialConfig != null) ? initialConfig.Clone() : CreateDefaultConfig();
            if (_workingConfig.Monitors == null)
            {
                _workingConfig.Monitors = new Dictionary<string, MonitorConfigEntry>(StringComparer.OrdinalIgnoreCase);
            }
            _onApply = onApply;
            _onResyncNow = onResyncNow;
            _onRefreshMonitors = onRefreshMonitors;

            EnsureMonitorEntries();
            if (_monitors.Count > 0)
            {
                _selectedDeviceName = _monitors[0].DeviceName;
            }

            _toolTip = new ToolTip();
            _toolTip.AutoPopDelay = 8000;
            _toolTip.InitialDelay = 400;

            _scale = WindowNative.GetDpiScale(null);
            _fonts.Rebuild(_scale);

            InitializeFormProperties();
            InitializeControls();
            ApplyFontsAndScale();
            RebuildMonitorCards();
            RefreshAllUi();
        }

        private static MultiScreenConfigSnapshot CreateDefaultConfig()
        {
            MultiScreenConfigSnapshot cfg = new MultiScreenConfigSnapshot();
            cfg.Mode = WallpaperMode.Sync;
            cfg.PrimaryOnly = false;
            cfg.SyncVideoPath = string.Empty;
            cfg.Monitors = new Dictionary<string, MonitorConfigEntry>(StringComparer.OrdinalIgnoreCase);
            return cfg;
        }

        private int S(int px)
        {
            return (int)Math.Round(px * _scale);
        }

        private void EnsureMonitorEntries()
        {
            if (_monitors == null) return;
            for (int i = 0; i < _monitors.Count; i++)
            {
                MonitorInfoItem m = _monitors[i];
                if (m == null || string.IsNullOrEmpty(m.DeviceName)) continue;
                MonitorConfigEntry existing;
                if (!_workingConfig.Monitors.TryGetValue(m.DeviceName, out existing) || existing == null)
                {
                    MonitorConfigEntry entry = new MonitorConfigEntry();
                    entry.DeviceName = m.DeviceName;
                    entry.Enabled = true;
                    entry.VideoPath = string.Empty;
                    _workingConfig.Monitors[m.DeviceName] = entry;
                }
            }
        }

        private void InitializeFormProperties()
        {
            Text = "LiteVideoWallpaper - 多屏动态壁纸设置";
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.Sizable;
            MaximizeBox = true;
            MinimizeBox = true;
            BackColor = Theme.WindowBg;
            ForeColor = Theme.TextPrimary;
            AutoScaleMode = AutoScaleMode.None;
            DoubleBuffered = true;

            ClientSize = new Size(S(820), S(660));
            MinimumSize = new Size(S(740), S(580));

            try
            {
                Icon appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                if (appIcon != null) Icon = appIcon;
            }
            catch { }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            WindowNative.ApplyWin11WindowChrome(Handle);
            float actualScale = WindowNative.GetDpiScale(this);
            if (Math.Abs(actualScale - _scale) > 0.01f)
            {
                _scale = actualScale;
                _fonts.Rebuild(_scale);
                MinimumSize = new Size(S(740), S(580));
                ClientSize = new Size(S(820), S(660));
                ApplyFontsAndScale();
            }
            PerformCustomLayout();
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == WM_DPICHANGED)
            {
                int newDpi = (int)(m.WParam.ToInt64() & 0xFFFF);
                if (newDpi >= 96)
                {
                    _scale = newDpi / 96f;
                    _fonts.Rebuild(_scale);
                    MinimumSize = Size.Empty;
                    ApplyFontsAndScale();

                    try
                    {
                        WindowNative.WINRECT suggested = (WindowNative.WINRECT)Marshal.PtrToStructure(m.LParam, typeof(WindowNative.WINRECT));
                        WindowNative.SetWindowPos(Handle, IntPtr.Zero,
                            suggested.Left, suggested.Top,
                            suggested.Right - suggested.Left, suggested.Bottom - suggested.Top,
                            WindowNative.SWP_NOZORDER | WindowNative.SWP_NOACTIVATE);
                    }
                    catch { }

                    MinimumSize = new Size(S(740), S(580));
                    RefreshAllUi();
                    Invalidate(true);
                }
                m.Result = IntPtr.Zero;
                return;
            }
            base.WndProc(ref m);
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            if (ClientSize.Width <= 0 || ClientSize.Height <= 0) return;
            PerformCustomLayout();
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            base.OnFormClosed(e);
            if (_resyncFeedbackTimer != null)
            {
                _resyncFeedbackTimer.Stop();
                _resyncFeedbackTimer.Dispose();
                _resyncFeedbackTimer = null;
            }
            _toolTip.Dispose();
            _fonts.Dispose();
        }

        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (keyData == Keys.Escape)
            {
                DialogResult = DialogResult.Cancel;
                Close();
                return true;
            }
            return base.ProcessCmdKey(ref msg, keyData);
        }

        private void InitializeControls()
        {
            // Conditional PrimaryOnly warning banner
            _primaryBanner = new DoubleBufferedPanel();
            _primaryBanner.BackColor = Theme.WindowBg;
            _primaryBanner.Paint += OnPrimaryBannerPaint;

            _btnDisablePrimaryOnly = new StyledButton();
            _btnDisablePrimaryOnly.Text = "解除限制并启用多屏";
            _btnDisablePrimaryOnly.Kind = ButtonKind.Secondary;
            _btnDisablePrimaryOnly.Click += OnDisablePrimaryOnlyClicked;
            _primaryBanner.Controls.Add(_btnDisablePrimaryOnly);

            // Module 1: Monitor topology preview canvas
            _canvas = new MonitorTopologyCanvas(_fonts);
            _canvas.SelectedMonitorChanged += OnCanvasMonitorSelected;
            _canvas.MonitorToggleRequested += OnCanvasMonitorToggleRequested;

            // Module 2: Mode & global video bar
            _modeBarPanel = new DoubleBufferedPanel();
            _modeBarPanel.BackColor = Theme.WindowBg;
            _modeBarPanel.Paint += OnModeBarPaint;

            _modeSwitch = new SegmentedModeSwitch();
            _modeSwitch.ModeChanged += OnModeSwitchChanged;

            _syncVideoPathBox = new RecessedPathBox();

            _btnSelectGlobalVideo = new StyledButton();
            _btnSelectGlobalVideo.Kind = ButtonKind.Secondary;
            _btnSelectGlobalVideo.Click += OnSelectSyncVideoClicked;

            _btnSecondaryGlobalAction = new StyledButton();
            _btnSecondaryGlobalAction.Kind = ButtonKind.Secondary;
            _btnSecondaryGlobalAction.Click += OnSecondaryGlobalActionClicked;

            _modeBarPanel.Controls.Add(_modeSwitch);
            _modeBarPanel.Controls.Add(_syncVideoPathBox);
            _modeBarPanel.Controls.Add(_btnSelectGlobalVideo);
            _modeBarPanel.Controls.Add(_btnSecondaryGlobalAction);

            // Module 3: Monitor list header + scrollable list
            _listHeaderPanel = new DoubleBufferedPanel();
            _listHeaderPanel.BackColor = Theme.WindowBg;
            _listHeaderPanel.Paint += OnListHeaderPaint;

            _btnEnableAll = new StyledButton();
            _btnEnableAll.Text = "全部启用";
            _btnEnableAll.Kind = ButtonKind.TextLink;
            _btnEnableAll.Click += OnEnableAllClicked;
            _listHeaderPanel.Controls.Add(_btnEnableAll);

            _monitorListScroll = new DoubleBufferedPanel();
            _monitorListScroll.BackColor = Theme.WindowBg;
            _monitorListScroll.AutoScroll = true;

            // Module 4: Footer action bar
            _footerPanel = new DoubleBufferedPanel();
            _footerPanel.BackColor = Theme.FooterBg;
            _footerPanel.Paint += OnFooterPaint;

            _btnRefreshMonitors = new StyledButton();
            _btnRefreshMonitors.Text = "刷新显示器";
            _btnRefreshMonitors.Kind = ButtonKind.Secondary;
            _btnRefreshMonitors.Glyph = ButtonGlyph.RefreshArc;
            _btnRefreshMonitors.Click += OnRefreshMonitorsClicked;

            _chkPrimaryOnly = new DarkCheckBox();
            _chkPrimaryOnly.Text = "仅主显示器播放（省电）";
            _chkPrimaryOnly.CheckedChanged += OnPrimaryOnlyCheckboxChanged;

            _btnApply = new StyledButton();
            _btnApply.Text = "应用";
            _btnApply.Kind = ButtonKind.Secondary;
            _btnApply.Click += OnApplyClicked;

            _btnOk = new StyledButton();
            _btnOk.Text = "确定";
            _btnOk.Kind = ButtonKind.Primary;
            _btnOk.Click += OnOkClicked;

            _btnCancel = new StyledButton();
            _btnCancel.Text = "取消";
            _btnCancel.Kind = ButtonKind.Secondary;
            _btnCancel.Click += OnCancelClicked;

            _footerPanel.Controls.Add(_btnRefreshMonitors);
            _footerPanel.Controls.Add(_chkPrimaryOnly);
            _footerPanel.Controls.Add(_btnApply);
            _footerPanel.Controls.Add(_btnOk);
            _footerPanel.Controls.Add(_btnCancel);

            Controls.Add(_primaryBanner);
            Controls.Add(_canvas);
            Controls.Add(_modeBarPanel);
            Controls.Add(_listHeaderPanel);
            Controls.Add(_monitorListScroll);
            Controls.Add(_footerPanel);
        }

        private void ApplyFontsAndScale()
        {
            _btnDisablePrimaryOnly.SetScale(_scale, _fonts.Body);
            _modeSwitch.SetScale(_scale, _fonts.Section, _fonts.Body);
            _syncVideoPathBox.SetScale(_scale, _fonts.Body);
            _btnSelectGlobalVideo.SetScale(_scale, _fonts.Body);
            _btnSecondaryGlobalAction.SetScale(_scale, _fonts.Body);
            _btnEnableAll.SetScale(_scale, _fonts.Caption);
            _btnRefreshMonitors.SetScale(_scale, _fonts.Body);
            _chkPrimaryOnly.SetScale(_scale, _fonts.Body);
            _btnApply.SetScale(_scale, _fonts.Body);
            _btnOk.SetScale(_scale, _fonts.Section);
            _btnCancel.SetScale(_scale, _fonts.Body);
        }

        private void OnPrimaryBannerPaint(object sender, PaintEventArgs e)
        {
            if (_primaryBanner.Width <= 8 || _primaryBanner.Height <= 8) return;
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            RectangleF rect = new RectangleF(0.5f, 0.5f, _primaryBanner.Width - 2f, _primaryBanner.Height - 2f);
            using (GraphicsPath path = Theme.CreateRoundedRect(rect, S(6)))
            {
                using (SolidBrush br = new SolidBrush(Theme.WarningBg))
                    g.FillPath(br, path);
                using (Pen pen = new Pen(Theme.WarningBorder, 1f))
                    g.DrawPath(pen, path);
            }

            int iconSz = S(14);
            int iconX = S(12);
            int iconY = (_primaryBanner.Height - iconSz) / 2;
            Theme.DrawWarningTriangle(g, new RectangleF(iconX, iconY, iconSz, iconSz), Theme.WarningFg);

            int textX = iconX + iconSz + S(8);
            int textW = Math.Max(S(40), _btnDisablePrimaryOnly.Left - textX - S(10));
            TextRenderer.DrawText(g, "当前已开启「仅主显示器播放」限制，副屏壁纸暂不生效", _fonts.Body,
                new Rectangle(textX, 0, textW, _primaryBanner.Height), Theme.WarningFg,
                TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
        }

        private void OnModeBarPaint(object sender, PaintEventArgs e)
        {
            if (_modeBarPanel.Width <= 8 || _modeBarPanel.Height <= 8) return;
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            RectangleF rect = new RectangleF(0.5f, 0.5f, _modeBarPanel.Width - 2f, _modeBarPanel.Height - 2f);
            using (GraphicsPath path = Theme.CreateRoundedRect(rect, S(8)))
            {
                using (SolidBrush br = new SolidBrush(Theme.SurfaceBg))
                    g.FillPath(br, path);
                using (Pen pen = new Pen(Theme.BorderSubtle, 1f))
                    g.DrawPath(pen, path);
            }

            int padX = S(12);
            int row1Y = S(8);
            int row1H = S(32);
            int labelW = S(64);

            // Row 1 left label
            TextRenderer.DrawText(g, "壁纸模式", _fonts.Section, new Rectangle(padX, row1Y, labelW, row1H),
                Theme.TextPrimary, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);

            // Row 1 right hint
            int hintX = _modeSwitch.Right + S(12);
            int hintW = Math.Max(0, _modeBarPanel.Width - padX - hintX);
            if (hintW > S(30))
            {
                string hint = (_workingConfig.Mode == WallpaperMode.Sync)
                    ? "所有启用屏幕同步播放同一壁纸并自动对齐进度"
                    : "每块屏幕独立开关、指定专属壁纸或跟随默认视频";
                TextRenderer.DrawText(g, hint, _fonts.Caption, new Rectangle(hintX, row1Y, hintW, row1H),
                    Theme.TextSecondary, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            }

            // Row 2 left label
            int row2Y = row1Y + row1H + S(8);
            int row2H = S(32);
            string row2Label = (_workingConfig.Mode == WallpaperMode.Sync) ? "同步视频" : "默认视频";
            TextRenderer.DrawText(g, row2Label, _fonts.Section, new Rectangle(padX, row2Y, labelW, row2H),
                Theme.TextPrimary, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);
        }

        private void OnListHeaderPaint(object sender, PaintEventArgs e)
        {
            if (_listHeaderPanel.Width <= 8 || _listHeaderPanel.Height <= 8) return;
            string header = string.Format("已连接显示器 ({0})", _monitors.Count);
            TextRenderer.DrawText(e.Graphics, header, _fonts.Section,
                new Rectangle(0, 0, Math.Max(S(100), _btnEnableAll.Left - S(8)), _listHeaderPanel.Height),
                Theme.TextPrimary, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);
        }

        private void OnFooterPaint(object sender, PaintEventArgs e)
        {
            if (_footerPanel.Width <= 4 || _footerPanel.Height <= 4) return;
            using (Pen pen = new Pen(Theme.BorderSubtle, 1f))
            {
                e.Graphics.DrawLine(pen, 0, 0, _footerPanel.Width, 0);
            }
        }

        private void PerformCustomLayout()
        {
            if (_canvas == null || ClientSize.Width <= 0 || ClientSize.Height <= 0) return;

            int marginX = S(16);
            int topY = S(12);
            int gapY = S(10);
            int contentW = Math.Max(S(300), ClientSize.Width - marginX * 2);
            int footerH = S(50);

            int y = topY;

            // Conditional PrimaryOnly banner
            _primaryBanner.Visible = _workingConfig.PrimaryOnly;
            if (_workingConfig.PrimaryOnly)
            {
                int bannerH = S(36);
                _primaryBanner.Bounds = new Rectangle(marginX, y, contentW, bannerH);
                int btnW = S(146);
                int btnH = S(26);
                _btnDisablePrimaryOnly.Bounds = new Rectangle(contentW - S(10) - btnW, (bannerH - btnH) / 2, btnW, btnH);
                y += bannerH + gapY;
            }

            // Module 1: Topology Canvas (S(184))
            int canvasH = S(184);
            _canvas.Bounds = new Rectangle(marginX, y, contentW, canvasH);
            y += canvasH + gapY;

            // Module 2: Mode & Global Video Bar (fixed S(88))
            int modeBarH = S(88);
            _modeBarPanel.Bounds = new Rectangle(marginX, y, contentW, modeBarH);

            int padX = S(12);
            int labelW = S(64);
            int ctrlLeft = padX + labelW + S(8);

            _modeSwitch.Bounds = new Rectangle(ctrlLeft, S(9), S(248), S(30));

            int row2Y = S(48);
            int row2H = S(30);
            int btnGap = S(8);
            int wAction2 = S(112);
            int wAction1 = S(92);

            int rx = contentW - padX;
            _btnSecondaryGlobalAction.Bounds = new Rectangle(rx - wAction2, row2Y, wAction2, row2H);
            rx -= (wAction2 + btnGap);
            _btnSelectGlobalVideo.Bounds = new Rectangle(rx - wAction1, row2Y, wAction1, row2H);
            rx -= (wAction1 + btnGap);
            _syncVideoPathBox.Bounds = new Rectangle(ctrlLeft, row2Y, Math.Max(S(80), rx - ctrlLeft), row2H);

            y += modeBarH + gapY;

            // Module 3: List header (S(22)) + Scrollable cards
            int listHeaderH = S(22);
            _listHeaderPanel.Bounds = new Rectangle(marginX, y, contentW, listHeaderH);
            int enableAllW = S(64);
            _btnEnableAll.Bounds = new Rectangle(contentW - enableAllW, 0, enableAllW, listHeaderH);
            y += listHeaderH + S(6);

            int listBottom = ClientSize.Height - footerH - S(12);
            int listH = Math.Max(S(72), listBottom - y);
            _monitorListScroll.Bounds = new Rectangle(marginX, y, contentW, listH);
            LayoutMonitorCards();

            // Module 4: Footer (S(50))
            _footerPanel.Bounds = new Rectangle(0, ClientSize.Height - footerH, ClientSize.Width, footerH);
            int fBtnH = S(32);
            int fBtnY = (footerH - fBtnH) / 2;

            int refreshW = S(102);
            _btnRefreshMonitors.Bounds = new Rectangle(marginX, fBtnY, refreshW, fBtnH);

            int cancelW = S(78);
            int okW = S(84);
            int applyW = S(78);
            int fGap = S(8);

            int fRight = ClientSize.Width - marginX;
            _btnCancel.Bounds = new Rectangle(fRight - cancelW, fBtnY, cancelW, fBtnH);
            fRight -= (cancelW + fGap);
            _btnOk.Bounds = new Rectangle(fRight - okW, fBtnY, okW, fBtnH);
            fRight -= (okW + fGap);
            _btnApply.Bounds = new Rectangle(fRight - applyW, fBtnY, applyW, fBtnH);

            int chkX = _btnRefreshMonitors.Right + S(14);
            int chkW = Math.Min(S(210), Math.Max(S(180), _btnApply.Left - chkX - S(10)));
            _chkPrimaryOnly.Bounds = new Rectangle(chkX, fBtnY, chkW, fBtnH);
        }

        private void RebuildMonitorCards()
        {
            _monitorListScroll.SuspendLayout();
            for (int i = 0; i < _monitorCards.Count; i++)
            {
                _monitorListScroll.Controls.Remove(_monitorCards[i]);
                _monitorCards[i].Dispose();
            }
            _monitorCards.Clear();

            for (int i = 0; i < _monitors.Count; i++)
            {
                MonitorInfoItem mon = _monitors[i];
                MonitorCardControl card = new MonitorCardControl(mon, _fonts, _toolTip);
                string deviceName = mon.DeviceName;
                bool isPrimary = mon.IsPrimary;

                card.CardSelected += delegate
                {
                    SelectMonitor(deviceName, false);
                };
                card.EnabledToggled += delegate(object s, bool isEnabled)
                {
                    OnMonitorEnabledToggled(deviceName, isPrimary, isEnabled);
                };
                card.ChooseVideoClicked += delegate
                {
                    OnChooseMonitorVideo(deviceName, isPrimary);
                };
                card.FollowDefaultClicked += delegate
                {
                    OnFollowDefaultVideo(deviceName);
                };
                card.ApplyToAllClicked += delegate
                {
                    OnApplyMonitorVideoToAll(deviceName);
                };

                _monitorCards.Add(card);
                _monitorListScroll.Controls.Add(card);
            }

            _monitorListScroll.ResumeLayout(true);
            LayoutMonitorCards();
        }

        private void LayoutMonitorCards()
        {
            if (_monitorListScroll == null || _monitorListScroll.ClientSize.Width <= 0) return;

            int gap = S(6);
            int cardH = S(68);
            int totalH = (_monitorCards.Count > 0) ? (_monitorCards.Count * cardH + (_monitorCards.Count - 1) * gap) : 0;
            bool needScroll = (totalH > _monitorListScroll.ClientSize.Height);
            int cardW = Math.Max(S(240), _monitorListScroll.Width - (needScroll ? SystemInformation.VerticalScrollBarWidth + S(4) : 0));

            int y = _monitorListScroll.AutoScrollPosition.Y;
            for (int i = 0; i < _monitorCards.Count; i++)
            {
                MonitorCardControl card = _monitorCards[i];
                card.Bounds = new Rectangle(0, y, cardW, cardH);
                card.LayoutChildren();
                y += cardH + gap;
            }
        }

        private void RefreshAllUi()
        {
            _modeSwitch.Mode = _workingConfig.Mode;

            if (_workingConfig.Mode == WallpaperMode.Sync)
            {
                _btnSelectGlobalVideo.Text = "选择视频...";
                if (_resyncFeedbackTimer == null || !_resyncFeedbackTimer.Enabled)
                {
                    _btnSecondaryGlobalAction.Text = "立即同步进度";
                }
                _btnSecondaryGlobalAction.Glyph = ButtonGlyph.SyncArrows;
                _btnSecondaryGlobalAction.Enabled = true;
            }
            else
            {
                _btnSelectGlobalVideo.Text = "更换默认...";
                _btnSecondaryGlobalAction.Text = "全部恢复默认";
                _btnSecondaryGlobalAction.Glyph = ButtonGlyph.None;
                _btnSecondaryGlobalAction.Enabled = HasAnyCustomMonitorVideo();
            }

            string syncPath = _workingConfig.SyncVideoPath ?? string.Empty;
            bool isEmpty = string.IsNullOrEmpty(syncPath);
            _syncVideoPathBox.IsPlaceholder = isEmpty;
            _syncVideoPathBox.Text = isEmpty ? "未指定视频" : syncPath;
            _toolTip.SetToolTip(_syncVideoPathBox, isEmpty ? "点击右侧按钮选择默认壁纸视频" : syncPath);

            _suppressPrimaryCheck = true;
            _chkPrimaryOnly.Checked = _workingConfig.PrimaryOnly;
            _suppressPrimaryCheck = false;

            _canvas.UpdateData(_monitors, _workingConfig, _selectedDeviceName, _scale);

            for (int i = 0; i < _monitorCards.Count; i++)
            {
                MonitorCardControl card = _monitorCards[i];
                MonitorConfigEntry entry = GetOrCreateEntry(card.DeviceName);
                bool selected = string.Equals(card.DeviceName, _selectedDeviceName, StringComparison.OrdinalIgnoreCase);
                card.UpdateState(
                    _workingConfig.Mode,
                    _workingConfig.PrimaryOnly,
                    _workingConfig.SyncVideoPath,
                    entry.Enabled,
                    entry.VideoPath,
                    selected,
                    _scale);
            }

            _btnApply.Enabled = _isDirty;
            _modeBarPanel.Invalidate();
            _listHeaderPanel.Invalidate();
            _primaryBanner.Invalidate();
            PerformCustomLayout();
        }

        private bool HasAnyCustomMonitorVideo()
        {
            for (int i = 0; i < _monitors.Count; i++)
            {
                MonitorConfigEntry entry = GetOrCreateEntry(_monitors[i].DeviceName);
                if (!string.IsNullOrEmpty(entry.VideoPath)) return true;
            }
            return false;
        }

        private MonitorConfigEntry GetOrCreateEntry(string deviceName)
        {
            MonitorConfigEntry entry;
            if (!_workingConfig.Monitors.TryGetValue(deviceName, out entry) || entry == null)
            {
                entry = new MonitorConfigEntry();
                entry.DeviceName = deviceName;
                entry.Enabled = true;
                entry.VideoPath = string.Empty;
                _workingConfig.Monitors[deviceName] = entry;
            }
            return entry;
        }

        private MonitorInfoItem FindMonitor(string deviceName)
        {
            for (int i = 0; i < _monitors.Count; i++)
            {
                if (string.Equals(_monitors[i].DeviceName, deviceName, StringComparison.OrdinalIgnoreCase))
                    return _monitors[i];
            }
            return null;
        }

        private void MarkDirty()
        {
            _isDirty = true;
            _btnApply.Enabled = true;
        }

        private void SelectMonitor(string deviceName, bool scrollIntoView)
        {
            _selectedDeviceName = deviceName;
            _canvas.SelectedDeviceName = deviceName;

            for (int i = 0; i < _monitorCards.Count; i++)
            {
                MonitorCardControl card = _monitorCards[i];
                MonitorConfigEntry entry = GetOrCreateEntry(card.DeviceName);
                bool selected = string.Equals(card.DeviceName, _selectedDeviceName, StringComparison.OrdinalIgnoreCase);
                card.UpdateState(
                    _workingConfig.Mode,
                    _workingConfig.PrimaryOnly,
                    _workingConfig.SyncVideoPath,
                    entry.Enabled,
                    entry.VideoPath,
                    selected,
                    _scale);

                if (selected && scrollIntoView)
                {
                    _monitorListScroll.ScrollControlIntoView(card);
                }
            }
        }

        // ---- Event handlers ----

        private void OnCanvasMonitorSelected(object sender, string deviceName)
        {
            SelectMonitor(deviceName, true);
        }

        private void OnCanvasMonitorToggleRequested(object sender, string deviceName)
        {
            MonitorInfoItem mon = FindMonitor(deviceName);
            if (mon == null) return;
            MonitorConfigEntry entry = GetOrCreateEntry(deviceName);
            OnMonitorEnabledToggled(deviceName, mon.IsPrimary, !entry.Enabled);
        }

        private void OnModeSwitchChanged(object sender, EventArgs e)
        {
            if (_workingConfig.Mode == _modeSwitch.Mode) return;
            _workingConfig.Mode = _modeSwitch.Mode;
            if (_workingConfig.PrimaryOnly)
            {
                _workingConfig.PrimaryOnly = false;
            }
            MarkDirty();
            RefreshAllUi();
        }

        private void OnDisablePrimaryOnlyClicked(object sender, EventArgs e)
        {
            _workingConfig.PrimaryOnly = false;
            MarkDirty();
            RefreshAllUi();
        }

        private void OnPrimaryOnlyCheckboxChanged(object sender, EventArgs e)
        {
            if (_suppressPrimaryCheck) return;
            _workingConfig.PrimaryOnly = _chkPrimaryOnly.Checked;
            MarkDirty();
            RefreshAllUi();
        }

        private void OnSelectSyncVideoClicked(object sender, EventArgs e)
        {
            string picked = BrowseVideoFile(_workingConfig.SyncVideoPath);
            if (!string.IsNullOrEmpty(picked))
            {
                _workingConfig.SyncVideoPath = picked;
                MarkDirty();
                RefreshAllUi();
            }
        }

        private void OnSecondaryGlobalActionClicked(object sender, EventArgs e)
        {
            if (_workingConfig.Mode == WallpaperMode.Sync)
            {
                if (_isDirty && _onApply != null)
                {
                    _onApply(_workingConfig.Clone());
                    _isDirty = false;
                    _btnApply.Enabled = false;
                }
                if (_onResyncNow != null)
                {
                    _onResyncNow();
                }
                ShowResyncFeedback();
            }
            else
            {
                for (int i = 0; i < _monitors.Count; i++)
                {
                    MonitorConfigEntry entry = GetOrCreateEntry(_monitors[i].DeviceName);
                    entry.VideoPath = string.Empty;
                }
                MarkDirty();
                RefreshAllUi();
            }
        }

        private void ShowResyncFeedback()
        {
            _btnSecondaryGlobalAction.Text = "已同步";
            if (_resyncFeedbackTimer == null)
            {
                _resyncFeedbackTimer = new Timer();
                _resyncFeedbackTimer.Interval = 1200;
                _resyncFeedbackTimer.Tick += delegate
                {
                    _resyncFeedbackTimer.Stop();
                    if (_workingConfig.Mode == WallpaperMode.Sync)
                    {
                        _btnSecondaryGlobalAction.Text = "立即同步进度";
                    }
                };
            }
            _resyncFeedbackTimer.Stop();
            _resyncFeedbackTimer.Start();
        }

        private void OnEnableAllClicked(object sender, EventArgs e)
        {
            _workingConfig.PrimaryOnly = false;
            for (int i = 0; i < _monitors.Count; i++)
            {
                MonitorConfigEntry entry = GetOrCreateEntry(_monitors[i].DeviceName);
                entry.Enabled = true;
            }
            MarkDirty();
            RefreshAllUi();
        }

        private void OnMonitorEnabledToggled(string deviceName, bool isPrimary, bool isEnabled)
        {
            MonitorConfigEntry entry = GetOrCreateEntry(deviceName);
            entry.Enabled = isEnabled;
            if (isEnabled && !isPrimary && _workingConfig.PrimaryOnly)
            {
                _workingConfig.PrimaryOnly = false;
            }
            SelectMonitor(deviceName, false);
            MarkDirty();
            RefreshAllUi();
        }

        private void OnChooseMonitorVideo(string deviceName, bool isPrimary)
        {
            MonitorConfigEntry entry = GetOrCreateEntry(deviceName);
            string initialPath = !string.IsNullOrEmpty(entry.VideoPath) ? entry.VideoPath : _workingConfig.SyncVideoPath;
            string picked = BrowseVideoFile(initialPath);
            if (!string.IsNullOrEmpty(picked))
            {
                entry.VideoPath = picked;
                entry.Enabled = true;
                if (!isPrimary && _workingConfig.PrimaryOnly)
                {
                    _workingConfig.PrimaryOnly = false;
                }
                SelectMonitor(deviceName, false);
                MarkDirty();
                RefreshAllUi();
            }
        }

        private void OnFollowDefaultVideo(string deviceName)
        {
            MonitorConfigEntry entry = GetOrCreateEntry(deviceName);
            entry.VideoPath = string.Empty;
            SelectMonitor(deviceName, false);
            MarkDirty();
            RefreshAllUi();
        }

        private void OnApplyMonitorVideoToAll(string sourceDeviceName)
        {
            MonitorConfigEntry src = GetOrCreateEntry(sourceDeviceName);
            string targetVideo = !string.IsNullOrEmpty(src.VideoPath) ? src.VideoPath : _workingConfig.SyncVideoPath;
            if (string.IsNullOrEmpty(targetVideo)) return;

            _workingConfig.SyncVideoPath = targetVideo;
            for (int i = 0; i < _monitors.Count; i++)
            {
                MonitorConfigEntry entry = GetOrCreateEntry(_monitors[i].DeviceName);
                entry.VideoPath = targetVideo;
            }
            SelectMonitor(sourceDeviceName, false);
            MarkDirty();
            RefreshAllUi();
        }

        private void OnRefreshMonitorsClicked(object sender, EventArgs e)
        {
            if (_onRefreshMonitors == null) return;
            IList<MonitorInfoItem> latest = _onRefreshMonitors();
            if (latest != null)
            {
                _monitors = new List<MonitorInfoItem>(latest);
                EnsureMonitorEntries();

                bool stillExists = false;
                for (int i = 0; i < _monitors.Count; i++)
                {
                    if (string.Equals(_monitors[i].DeviceName, _selectedDeviceName, StringComparison.OrdinalIgnoreCase))
                    {
                        stillExists = true;
                        break;
                    }
                }
                if (!stillExists)
                {
                    _selectedDeviceName = _monitors.Count > 0 ? _monitors[0].DeviceName : null;
                }

                RebuildMonitorCards();
                RefreshAllUi();
            }
        }

        private void OnApplyClicked(object sender, EventArgs e)
        {
            if (_onApply != null)
            {
                _onApply(_workingConfig.Clone());
            }
            _isDirty = false;
            _btnApply.Enabled = false;
        }

        private void OnOkClicked(object sender, EventArgs e)
        {
            if (_onApply != null)
            {
                _onApply(_workingConfig.Clone());
                _isDirty = false;
            }
            DialogResult = DialogResult.OK;
            Close();
        }

        private void OnCancelClicked(object sender, EventArgs e)
        {
            DialogResult = DialogResult.Cancel;
            Close();
        }

        private string BrowseVideoFile(string currentPath)
        {
            using (OpenFileDialog dlg = new OpenFileDialog())
            {
                dlg.Title = "选择动态壁纸视频";
                dlg.Filter = VideoFileFilter;
                dlg.CheckFileExists = true;
                dlg.Multiselect = false;

                if (!string.IsNullOrEmpty(currentPath))
                {
                    try
                    {
                        string dir = Path.GetDirectoryName(currentPath);
                        if (!string.IsNullOrEmpty(dir) && Directory.Exists(dir))
                            dlg.InitialDirectory = dir;
                    }
                    catch { }
                }

                if (dlg.ShowDialog(this) == DialogResult.OK)
                {
                    return dlg.FileName;
                }
            }
            return null;
        }
    }
}
