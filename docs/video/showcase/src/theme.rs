use std::sync::LazyLock;

use fframes::{
    AnimateRuntimeInput, Frame, Shader, ShaderUniforms, Svgr, Transform,
    animation::{AnimationRuntime, Easing},
};

pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;

// Typography — exact files embedded in media/
pub const FONT_SANS: &str = "Inter";
pub const FONT_MONO: &str = "JetBrains Mono";

// Brand & Semantic Palette (Artifact Library v0.18.1)
pub const DARK_BG: &str = "#0B0F17";
pub const DARK_PANEL: &str = "#141A24";
pub const DARK_SOFT: &str = "#1C2432";
pub const DARK_LINE: &str = "#293445";
pub const DARK_INK: &str = "#F1F5F9";
pub const DARK_MUTED: &str = "#94A3B8";

pub const LIGHT_BG: &str = "#F6F8FC";
pub const LIGHT_PANEL: &str = "#FFFFFF";
pub const LIGHT_SOFT: &str = "#EEF2F8";
pub const LIGHT_LINE: &str = "#DCE3EE";
pub const LIGHT_INK: &str = "#0F172A";
pub const LIGHT_MUTED: &str = "#475569";

pub const BRAND_BLUE: &str = "#286AFA";
pub const BRAND_BLUE_BRIGHT: &str = "#60A5FA";
pub const BRAND_BLUE_SOFT: &str = "#EFF6FF";
pub const BRAND_BLUE_DARK_SOFT: &str = "#152544";

// v0.18.1 Mermaid semantic roles
pub const CYAN: &str = "#0891B2";
pub const CYAN_BRIGHT: &str = "#22D3EE";
pub const CYAN_SOFT: &str = "#ECFEFF";
pub const CYAN_DARK_SOFT: &str = "#0C2B35";
pub const CYAN_TEXT: &str = "#155E75";
pub const CYAN_DARK_TEXT: &str = "#A5F3FC";

pub const VIOLET: &str = "#7C3AED";
pub const VIOLET_BRIGHT: &str = "#A78BFA";
pub const VIOLET_SOFT: &str = "#F5F3FF";
pub const VIOLET_DARK_SOFT: &str = "#251A40";
pub const VIOLET_TEXT: &str = "#5B21B6";
pub const VIOLET_DARK_TEXT: &str = "#DDD6FE";

pub const AMBER: &str = "#D97706";
pub const AMBER_BRIGHT: &str = "#F59E0B";
pub const AMBER_SOFT: &str = "#FFFBEB";
pub const AMBER_DARK_SOFT: &str = "#2E210B";
pub const AMBER_TEXT: &str = "#92400E";
pub const AMBER_DARK_TEXT: &str = "#FDE68A";

pub const EMERALD: &str = "#059669";
pub const EMERALD_BRIGHT: &str = "#34D399";
pub const EMERALD_SOFT: &str = "#ECFDF5";
pub const EMERALD_DARK_SOFT: &str = "#0F2D22";

pub const SLATE: &str = "#64748B";
pub const SLATE_BRIGHT: &str = "#94A3B8";
pub const SLATE_SOFT: &str = "#F8FAFC";
pub const SLATE_DARK_SOFT: &str = "#1E2430";

// Cached AnimationRuntimes (never rebuilt per frame)
pub static SPRING_SNAPPY: LazyLock<AnimationRuntime> = LazyLock::new(|| {
    AnimationRuntime::new(
        2.5,
        &Easing::Spring {
            mass: 1.0,
            stiffness: 280.0,
            damping: 25.0,
        },
    )
});

pub static SPRING_SOFT: LazyLock<AnimationRuntime> = LazyLock::new(|| {
    AnimationRuntime::new(
        3.0,
        &Easing::Spring {
            mass: 1.0,
            stiffness: 170.0,
            damping: 20.0,
        },
    )
});

pub static EASE_OUT_FAST: LazyLock<AnimationRuntime> =
    LazyLock::new(|| AnimationRuntime::new(0.32, &Easing::EaseOut));

pub static EASE_OUT_MED: LazyLock<AnimationRuntime> =
    LazyLock::new(|| AnimationRuntime::new(0.55, &Easing::EaseOut));

pub static EASE_IN_FAST: LazyLock<AnimationRuntime> =
    LazyLock::new(|| AnimationRuntime::new(0.28, &Easing::EaseIn));

pub static EASE_IN_OUT_MED: LazyLock<AnimationRuntime> =
    LazyLock::new(|| AnimationRuntime::new(0.65, &Easing::EaseInOut));

pub static EASE_IN_OUT_LONG: LazyLock<AnimationRuntime> =
    LazyLock::new(|| AnimationRuntime::new(1.05, &Easing::EaseInOut));

pub static AURA_SHADER: LazyLock<Shader> =
    LazyLock::new(|| Shader::sksl(include_str!("shaders/aura.sksl")));

pub fn clamp01(v: f32) -> f32 {
    v.clamp(0.0, 1.0)
}

pub fn fade_in(frame: &Frame, at: f32) -> f32 {
    clamp01(frame.animate_runtime(AnimateRuntimeInput {
        on_second: at,
        from: 0.0,
        to: 1.0,
        animation_runtime: &EASE_OUT_FAST,
    }))
}

pub fn fade_out(frame: &Frame, at: f32) -> f32 {
    clamp01(frame.animate_runtime(AnimateRuntimeInput {
        on_second: at,
        from: 1.0,
        to: 0.0,
        animation_runtime: &EASE_IN_FAST,
    }))
}

pub fn spring_val(frame: &Frame, at: f32, from: f32, to: f32, snappy: bool) -> f32 {
    frame.animate_runtime(AnimateRuntimeInput {
        on_second: at,
        from,
        to,
        animation_runtime: if snappy { &SPRING_SNAPPY } else { &SPRING_SOFT },
    })
}

pub fn ease_val(frame: &Frame, at: f32, from: f32, to: f32, runtime: &AnimationRuntime) -> f32 {
    frame.animate_runtime(AnimateRuntimeInput {
        on_second: at,
        from,
        to,
        animation_runtime: runtime,
    })
}

/// Smooth cross-fade envelope for scenes using Overlap::Previous(0.4).
pub fn scene_fade(frame: &Frame, total_visible_sec: f32, fade_in_sec: f32, fade_out_sec: f32) -> f32 {
    let t = frame.seconds();
    let fi = if fade_in_sec > 0.0 {
        clamp01(t / fade_in_sec)
    } else {
        1.0
    };
    let fo = if fade_out_sec > 0.0 {
        clamp01((total_visible_sec - t) / fade_out_sec)
    } else {
        1.0
    };
    fi * fo
}

/// Subtle beat pulse at 120 BPM (0.5s beat).
pub fn beat_pulse(t: f32) -> f32 {
    let phase = (t % 0.5).max(0.0);
    (-phase * 8.0).exp()
}

/// Typewriter prefix helper (safe on UTF-8 char boundaries).
pub fn typed_text(full: &str, t: f32, start: f32, duration: f32) -> String {
    if t <= start {
        return String::new();
    }
    let p = clamp01((t - start) / duration.max(0.01));
    let total = full.chars().count();
    let count = ((total as f32) * p).round() as usize;
    full.chars().take(count).collect()
}

/// GPU SkSL studio aura background (runs natively on Skia Vulkan).
pub fn aura_bg<'a>(frame: &Frame, dark: f32) -> Svgr<'a> {
    let pulse = beat_pulse(frame.seconds());
    let layer = AURA_SHADER.draw(
        frame,
        ShaderUniforms::new()
            .float("uDark", dark)
            .float("uPulse", pulse),
    );
    fframes::svgr!(
        <image href={layer.href()} x="0" y="0" width="1920" height="1080" />
    )
}

/// Subtle architectural dot-grid overlay with scene-unique pattern ID.
pub fn subtle_grid<'a>(dark: bool, id: &'a str) -> Svgr<'a> {
    let stroke = if dark { "#1E293B" } else { "#CBD5E1" };
    let op = if dark { "0.35" } else { "0.42" };
    let fill_url = format!("url(#{id})");
    fframes::svgr!(
        <g opacity={op}>
            <defs>
                <pattern id={id} width="48" height="48" patternUnits="userSpaceOnUse">
                    <path d="M 48 0 L 0 0 0 48" fill="none" stroke={stroke} stroke-width="1" />
                </pattern>
            </defs>
            <rect width="1920" height="1080" fill={fill_url} />
        </g>
    )
}

/// Top section eyebrow pill (consistent grid alignment across scenes at x=120, y=62).
/// Auto-sizes width to label text so uppercase labels never overflow the pill border.
pub fn chapter_eyebrow<'a>(
    num: &'a str,
    label: &'a str,
    dark: bool,
    accent: &'a str,
    opacity: f32,
) -> Svgr<'a> {
    let pill_bg = if dark { "#161E2C" } else { "#FFFFFF" };
    let pill_bd = if dark { "#2B384D" } else { "#DCE3EE" };
    let txt = if dark { DARK_MUTED } else { LIGHT_MUTED };
    let pill_w = (124.0 + label.chars().count() as f32 * 14.6).max(380.0);
    fframes::svgr!(
        <g opacity={opacity} transform="translate(120, 62)">
            <rect x="0" y="0" width={pill_w} height="44" rx="22" fill={pill_bg} stroke={pill_bd} stroke-width="1.5" />
            <circle cx="24" cy="22" r="6" fill={accent} />
            <text x="44" y="29" font-family={FONT_MONO} font-size="20" font-weight="600" fill={accent}>{num}</text>
            <text x="86" y="29" font-family={FONT_SANS} font-size="21" font-weight="600" letter-spacing="0.8" fill={txt}>{label}</text>
        </g>
    )
}

/// Official Artifact Library rounded-square icon with 3 overlapping isometric document sheets.
/// Exact brand geometry & gradients derived from docs/media/logo-dark.svg (viewBox 157 172 343 336).
pub fn brand_icon<'a>(x: f32, y: f32, size: f32, id_prefix: &'a str) -> Svgr<'a> {
    let scale = size / 343.0;
    let g_blue = format!("{id_prefix}-blue");
    let g_back = format!("{id_prefix}-back");
    let g_mid = format!("{id_prefix}-mid");
    let g_front = format!("{id_prefix}-front");
    let u_blue = format!("url(#{g_blue})");
    let u_back = format!("url(#{g_back})");
    let u_mid = format!("url(#{g_mid})");
    let u_front = format!("url(#{g_front})");
    let tf = format!(
        "translate({x:.2}, {y:.2}) scale({scale:.4}) translate(-157, -172)"
    );
    fframes::svgr!(
        <g transform={tf}>
            <defs>
                <linearGradient id={g_blue} x1="157" y1="172" x2="500" y2="508" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#286AFA" />
                    <stop offset="100%" stop-color="#1D4ED8" />
                </linearGradient>
                <linearGradient id={g_back} x1="225" y1="224" x2="246" y2="425" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#C6D9FF" />
                    <stop offset="100%" stop-color="#BDD2FC" />
                </linearGradient>
                <linearGradient id={g_mid} x1="285" y1="266" x2="295" y2="448" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#F5F8FF" />
                    <stop offset="100%" stop-color="#E8F0FF" />
                </linearGradient>
                <linearGradient id={g_front} x1="336" y1="327" x2="435" y2="465" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#FFFFFF" />
                    <stop offset="100%" stop-color="#E4EDFF" />
                </linearGradient>
            </defs>
            <rect x="157" y="172" width="343" height="336" rx="74" fill={u_blue} />
            <path d="M249,415.88C248.54,416.58 246.81,417 246,417.3C244,418.04 241.98,418.85 240,419.66C233.31,422.4 224.91,427.74 218,422.8C216.84,421.98 216.12,421.17 215.33,420C214.74,419.12 214.12,418.03 213.86,417C212.64,412.03 212.95,407.09 212.96,402C212.96,395.33 213.02,388.67 212.96,382C212.74,357.67 212.88,333.33 212.99,309C213.02,302.67 212.95,296.33 212.96,290C212.96,283.18 213.34,276.61 217.69,271C222.25,265.13 230.51,263.28 237,260.47C250.7,254.54 264.36,248.46 278,242.43C289.6,237.31 301.46,232.72 313,227.47C318.83,224.82 324.59,221.45 331,223.81C336.66,225.89 336.77,233.06 336.5,238C336.43,239.26 336.62,240.77 336.41,242C336.35,242.36 336.34,242.88 336,243.01C333.16,244.11 330.53,245.74 327.75,247C323.31,249.02 318.56,250.66 314,252.34C311.93,253.1 310.07,254.42 308,255.18C300.81,257.84 293.86,261 286.82,264C282.08,266.03 276.91,267.52 272.4,270C270,271.32 267.34,271.94 265,273.46C261.1,276 257.92,279.24 255.22,283C252.49,286.8 250.51,291.4 249.7,296C249.01,299.94 249.35,304.01 249.31,308C249.25,313 249.22,318 249.23,323C249.27,344 249.33,365 249.34,386C249.34,392.67 249.34,399.33 249.3,406C249.28,409.11 249.75,412.88 249,415.88Z" fill={u_back} />
            <path d="M389,265.88C388.45,266.62 385.93,267.07 385,267.48C380.36,269.55 375.6,271.36 371,273.47C358.9,279.04 346.43,284.41 334,289.45C329.34,291.34 324.36,293.03 320,295.56C313.23,299.49 307.62,306.43 305.56,314C304.2,319 304.23,323.85 304.26,329C304.28,334.67 304.28,340.33 304.28,346C304.28,366.67 304.23,387.33 304.23,408C304.23,414.67 304.26,421.33 304.26,428C304.26,431.19 304.76,434.86 304.18,438C304.02,438.89 302.65,439.26 302,439.51C300.32,440.17 298.69,440.93 297,441.56C289.26,444.45 280.15,450.66 272.07,446C266.07,442.54 266.19,435.02 266.21,429C266.26,414.67 266.13,400.33 266.22,386C266.35,363.67 266.3,341.33 266.3,319C266.3,308.8 265.12,297 274,289.82C277.28,287.17 281.14,285.79 285,284.21C289.02,282.57 292.96,280.76 297,279.17C308.16,274.77 318.92,269.33 330,264.73C331.84,263.96 334.02,262.78 336,262.51C337.26,262.33 337.78,263.04 339,262.37C342.41,260.52 345.79,258.55 349.4,257C353.9,255.06 358.63,253.7 363,251.53C365.97,250.06 368.94,248.75 372,247.45C374.62,246.34 377.05,245.14 380,245.17C385.22,245.22 387.76,249.39 389,253.88C389.63,256.16 389.21,258.68 389.17,261C389.14,262.61 389.36,264.32 389,265.88Z" fill={u_mid} />
            <path d="M434,268.83C435.65,269.62 437.88,270.44 439.01,272C443.04,277.56 442.1,284.48 442.1,291C442.1,308 442.09,325 442.09,342C442.09,359 442.08,376 442.08,393C442.08,398 442.07,403 442.09,408C442.11,412.1 442.29,416.03 441.1,420C437.99,430.34 426.72,433.03 418,436.74C397.4,445.53 376.71,454.19 356,462.73C352.01,464.38 347.95,465.95 344,467.69C339.21,469.79 334.43,472.41 329,471.14C327.94,470.89 326.93,470.29 326,469.75C319.8,466.11 321.1,458.1 321.07,452C320.96,432.33 321.05,412.67 321.05,393C321.05,377 321.05,361 321.05,345C321.06,336.82 319.85,327.74 322.93,320C324.28,316.6 326.84,312.82 330,310.85C334.57,308.01 340.08,306.36 345,304.17C354.26,300.06 363.67,296.28 373,292.29C383.99,287.59 394.89,282.54 406,278.13C411.4,275.98 416.58,273.32 422,271.22C426.04,269.65 429.53,268.02 434,268.83ZM416,297.06C410.41,297.18 405.25,301.57 403.99,307C403.19,310.46 403.53,314.71 407,316.62C407.89,317.11 409.02,317.33 410,317.44C411.9,317.64 413.59,316.95 415.21,316C418.88,313.84 421.84,310.4 422.25,306C422.53,303.03 421.64,299.57 418.83,298C417.91,297.49 417.03,297.27 416,297.06ZM390.27,314C389.27,312.46 387.79,310.97 386,310.38C382.87,309.34 379.31,311.09 377,313.18C373.07,316.74 371.17,321.97 373.69,327C374.87,329.35 378.49,330.89 381,330.3C382.36,329.98 383.81,329.23 385,328.51C389.68,325.73 391.99,319.03 390.27,314ZM355,322.77C348.9,321.14 343.32,326.61 341.5,332C340.14,336.02 340.89,340.68 345,342.77C348.79,344.71 353.47,342.39 356,339.44C358.35,336.7 360.46,332.71 359.86,329C359.61,327.44 358.87,326.32 358,325.05C357.3,324.01 356.05,323.36 355,322.77Z" fill={u_front} fill-rule="evenodd" />
        </g>
    )
}

/// Crisp vector cursor arrow for interactive UI moments.
pub fn cursor_svg<'a>(x: f32, y: f32, press_scale: f32, opacity: f32) -> Svgr<'a> {
    let tf = format!("translate({x:.1}, {y:.1}) scale({press_scale:.3})");
    fframes::svgr!(
        <g opacity={opacity} transform={tf}>
            <path
                d="M 0 0 L 0 34 L 9 26 L 16 39 L 22 36 L 15 23 L 26 23 Z"
                fill="#0F172A"
                stroke="#FFFFFF"
                stroke-width="2.6"
                stroke-linejoin="round"
            />
        </g>
    )
}

pub fn scale_about(cx: f32, cy: f32, s: f32) -> Transform {
    Transform {
        translate_x: (cx * (1.0 - s)) as f64,
        translate_y: (cy * (1.0 - s)) as f64,
        scale: fframes::Scale {
            x: s as f64,
            y: s as f64,
        },
        ..Default::default()
    }
}
