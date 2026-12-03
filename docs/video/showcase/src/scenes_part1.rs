//! Scenes 1–3 for the Artifact Library v0.18.1 studio showcase video:
//! - Scene 1: `HookScene` (6.0s, dark studio terminal pain -> brand icon & hero lockup)
//! - Scene 2: `PublishScene` (6.0s + 0.4s overlap, live CLI publish -> web library + agent rail)
//! - Scene 3: `DiagramScene` (7.0s + 0.4s overlap, v0.18.1 Mermaid 12 + ELK + Light->Dark wipe)

use fframes::{Duration, FFramesContext, Frame, Overlap, Scene, Svgr, Transform};

use crate::theme::{
    AMBER, AMBER_BRIGHT, AMBER_DARK_SOFT, AMBER_DARK_TEXT, AMBER_SOFT, AMBER_TEXT, BRAND_BLUE,
    BRAND_BLUE_BRIGHT, BRAND_BLUE_DARK_SOFT, BRAND_BLUE_SOFT, CYAN, CYAN_BRIGHT, CYAN_DARK_SOFT,
    CYAN_DARK_TEXT, CYAN_SOFT, CYAN_TEXT, DARK_INK, DARK_MUTED, EASE_IN_OUT_LONG, EASE_IN_OUT_MED,
    EASE_OUT_MED, EMERALD, EMERALD_BRIGHT, FONT_MONO, FONT_SANS, LIGHT_INK, LIGHT_MUTED, SLATE,
    SLATE_BRIGHT, SLATE_DARK_SOFT, SLATE_SOFT, VIOLET, VIOLET_BRIGHT, VIOLET_DARK_SOFT,
    VIOLET_DARK_TEXT, VIOLET_SOFT, VIOLET_TEXT, aura_bg, beat_pulse, brand_icon, clamp01,
    ease_val, fade_in, fade_out, scale_about, scene_fade, spring_val, typed_text,
};

// ---------------------------------------------------------------------------
// Shared local helpers (unique `<defs>` IDs per scene/layer)
// ---------------------------------------------------------------------------

/// Subtle architectural grid overlay with a caller-supplied unique pattern ID
/// so overlapping cross-fade frames never collide on `<defs>` IDs.
fn scene_grid<'a>(dark: bool, pattern_id: &'a str) -> Svgr<'a> {
    let stroke = if dark { "#1E293B" } else { "#CBD5E1" };
    let op = if dark { "0.34" } else { "0.42" };
    let fill_ref = format!("url(#{pattern_id})");
    fframes::svgr!(
        <g opacity={op}>
            <defs>
                <pattern id={pattern_id} width="48" height="48" patternUnits="userSpaceOnUse">
                    <path d="M 48 0 L 0 0 0 48" fill="none" stroke={stroke} stroke-width="1" />
                </pattern>
            </defs>
            <rect width="1920" height="1080" fill={fill_ref} />
        </g>
    )
}

/// Top section eyebrow pill matching `theme::chapter_eyebrow`, with explicit width
/// so longer chapter labels never clip or overflow their pill container.
fn eyebrow_pill<'a>(
    num: &'a str,
    label: &'a str,
    width: f32,
    dark: bool,
    accent: &'a str,
    opacity: f32,
) -> Svgr<'a> {
    let pill_bg = if dark { "#161E2C" } else { "#FFFFFF" };
    let pill_bd = if dark { "#2B384D" } else { "#DCE3EE" };
    let txt = if dark { DARK_MUTED } else { LIGHT_MUTED };
    let w = width.max(120.0);
    fframes::svgr!(
        <g opacity={opacity} transform="translate(120, 62)">
            <rect x="0" y="0" width={w} height="44" rx="22" fill={pill_bg} stroke={pill_bd} stroke-width="1.5" />
            <circle cx="24" cy="22" r="6" fill={accent} />
            <text x="44" y="29" font-family={FONT_MONO} font-size="20" font-weight="600" fill={accent}>{num}</text>
            <text x="86" y="29" font-family={FONT_SANS} font-size="21" font-weight="600" letter-spacing="0.8" fill={txt}>{label}</text>
        </g>
    )
}

// ===========================================================================
// SCENE 1 — HOOK SCENE (6.0s, no overlap)
// ===========================================================================

#[derive(Debug)]
pub struct HookScene;

impl Scene for HookScene {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(6.0)
    }

    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        // Frame 0 is already at full opacity (no fade from black); smooth exit into PublishScene.
        let envelope = scene_fade(&frame, 6.0, 0.0, 0.4);

        // Phase A: Raw agent terminal pain (0.0s .. 1.9s)
        let term_scale = ease_val(&frame, 1.15, 1.0, 0.42, &EASE_IN_OUT_MED).max(0.1);
        let term_op = clamp01(ease_val(&frame, 1.24, 1.0, 0.0, &EASE_OUT_MED));
        let scroll_y = -(t.min(2.1) * 52.0);
        let thumb_y = 318.0 + (t.min(2.1) * 34.0);

        let pain_op = fade_out(&frame, 2.15);
        let pain_y = ease_val(&frame, 2.12, 0.0, -24.0, &EASE_OUT_MED);

        // Phase B: Brand icon spring + radial glow ring (1.55s .. 6.0s)
        let icon_scale = spring_val(&frame, 1.55, 0.72, 1.0, false).max(0.1);
        let icon_op = fade_in(&frame, 1.50);
        let icon_float = if t > 2.2 {
            ((t - 2.2) * 2.1).sin() * 3.0
        } else {
            0.0
        };

        let pulse = beat_pulse(t);
        let glow_r = (195.0 + pulse * 18.0).max(1.0);
        let glow_op = icon_op * (0.48 + pulse * 0.14);

        // Expanding pop ring synced to pop.wav at 1.90s
        let ring_p = clamp01((t - 1.85) / 0.72);
        let ring_r = (92.0 + ring_p * 86.0).max(1.0);
        let ring_op = if t >= 1.85 && t <= 2.65 {
            (1.0 - ring_p) * 0.58
        } else {
            0.0
        };

        // Hero display choreography (2.55s .. 6.0s)
        let h1_y = spring_val(&frame, 2.55, 34.0, 0.0, false);
        let h1_op = fade_in(&frame, 2.52);

        let h2_y = spring_val(&frame, 2.67, 34.0, 0.0, false);
        let h2_op = fade_in(&frame, 2.64);

        let sub_y = spring_val(&frame, 2.86, 26.0, 0.0, false);
        let sub_op = fade_in(&frame, 2.84);

        // 3 staggered feature pills (3.10s, 3.19s, 3.28s)
        let pills: [(&str, f32, f32, &str, f32); 3] = [
            ("Self-hosted", 652.0, 206.0, BRAND_BLUE_BRIGHT, 3.10),
            ("Open source", 878.0, 214.0, EMERALD_BRIGHT, 3.19),
            ("v0.18.1", 1112.0, 156.0, CYAN_BRIGHT, 3.28),
        ];

        let pill_nodes: Vec<Svgr<'a>> = pills
            .into_iter()
            .map(|(label, x, w, dot_color, at)| {
                let py = spring_val(&frame, at, 22.0, 0.0, true);
                let pop = fade_in(&frame, at);
                fframes::svgr!(
                    <g opacity={pop} transform={Transform::translate(x, 735.0 + py)}>
                        <rect x="0" y="0" width={w} height="50" rx="25" fill="#141D2D" stroke="#2A3952" stroke-width="1.5" />
                        <circle cx="28" cy="25" r="6" fill={dot_color} />
                        <text x="46" y="33" font-family={FONT_SANS} font-size="23" font-weight="600" fill="#E2E8F0">
                            {label}
                        </text>
                    </g>
                )
            })
            .collect();

        // Terminal markdown lines (raw, dense wall-of-text feel)
        let md_lines: [(&str, &str, &str, &str); 13] = [
            ("0411", "## 4.2 Database Migration Plan", BRAND_BLUE_BRIGHT, "700"),
            ("0412", "> NOTE: cross-check section 1.3 and appendix B before applying", "#64748B", "400"),
            ("0413", "- [ ] Update shard index on primary & replica nodes", "#CBD5E1", "400"),
            ("0414", "- [ ] Backfill tenant_id across 14.2M rows (batch=5000)", "#CBD5E1", "400"),
            ("0415", "| Table         | Rows   | Lock Mode   | Est. Time |", "#94A3B8", "500"),
            ("0416", "|---------------|--------|-------------|-----------|", "#475569", "400"),
            ("0417", "| orders_v2     | 14.2M  | SHARE ROW   | ~18m 40s  |", "#94A3B8", "400"),
            ("0418", "| audit_events  | 89.6M  | ACCESS EXCL | ~41m 15s  |", "#94A3B8", "400"),
            ("0419", "### 4.3 Rollback Topology (ASCII)", BRAND_BLUE_BRIGHT, "700"),
            ("0420", "[Client] ---> [API GW] ---> [Shard 01..08] ---> [WAL]", "#94A3B8", "400"),
            ("0421", "- [ ] Verify zero-downtime cutover with 3 reviewers", "#CBD5E1", "400"),
            ("0422", "- [ ] Confirm rollback script checksum (sha256: 9f4c...)", "#CBD5E1", "400"),
            ("0423", "Waiting for approval... (scroll up 1,420 lines)", AMBER_BRIGHT, "600"),
        ];

        let line_nodes: Vec<Svgr<'a>> = md_lines
            .into_iter()
            .enumerate()
            .map(|(i, (lineno, body, color, weight))| {
                let ly = 338.0 + (i as f32) * 34.0;
                fframes::svgr!(
                    <g>
                        <text x="394" y={ly} font-family={FONT_MONO} font-size="18" font-weight="400" fill="#475569">
                            {lineno}
                        </text>
                        <text x="466" y={ly} font-family={FONT_MONO} font-size="20" font-weight={weight} fill={color}>
                            {body}
                        </text>
                    </g>
                )
            })
            .collect();

        fframes::svgr!(
            <g opacity={envelope}>
                <defs>
                    <clipPath id="s1-term-clip">
                        <rect x="372" y="302" width="1176" height="404" />
                    </clipPath>
                    <linearGradient id="s1-term-fade" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#0D131F" stop-opacity="0" />
                        <stop offset="100%" stop-color="#0D131F" stop-opacity="0.96" />
                    </linearGradient>
                    <radialGradient id="s1-glow" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stop-color="#286AFA" stop-opacity="0.58" />
                        <stop offset="48%" stop-color="#60A5FA" stop-opacity="0.18" />
                        <stop offset="100%" stop-color="#286AFA" stop-opacity="0" />
                    </radialGradient>
                </defs>

                {aura_bg(&frame, 1.0)}
                {scene_grid(true, "s1-grid")}

                // Phase A Headline: already visible at frame 0, fades out cleanly 2.15..2.45s
                <g opacity={pain_op} transform={Transform::translate(0.0, pain_y)}>
                    <text
                        x="960"
                        y="170"
                        text-anchor="middle"
                        font-family={FONT_SANS}
                        font-size="64"
                        font-weight="800"
                        letter-spacing="-2"
                        fill={DARK_INK}
                    >
                        "Stop reading agent output in a terminal."
                    </text>
                </g>

                // Phase A Terminal Panel: visible at frame 0, compresses away 1.15..1.9s
                {if term_op > 0.005 {
                    Some(fframes::svgr!(
                        <g opacity={term_op} transform={scale_about(960.0, 480.0, term_scale)}>
                            // Soft depth shadow
                            <rect x="370" y="254" width="1200" height="480" rx="18" fill="#04070D" opacity="0.55" />
                            // Terminal frame
                            <rect x="360" y="240" width="1200" height="480" rx="18" fill="#0D131F" stroke="#253247" stroke-width="1.5" />
                            // Header bar
                            <path d="M 378 240 L 1542 240 Q 1560 240 1560 258 L 1560 296 L 360 296 L 360 258 Q 360 240 378 240 Z" fill="#141C2B" />
                            <line x1="360" y1="296" x2="1560" y2="296" stroke="#233046" stroke-width="1.2" />
                            // macOS dots
                            <circle cx="390" cy="268" r="6.5" fill="#EF4444" />
                            <circle cx="412" cy="268" r="6.5" fill="#F59E0B" />
                            <circle cx="434" cy="268" r="6.5" fill="#22C55E" />
                            // Filename + size meta
                            <text
                                x="960"
                                y="275"
                                text-anchor="middle"
                                font-family={FONT_MONO}
                                font-size="19"
                                font-weight="500"
                                fill={DARK_MUTED}
                            >
                                "PLAN.md · 1,840 lines · 64 KB"
                            </text>
                            // Raw markdown tag
                            <rect x="1394" y="253" width="144" height="30" rx="15" fill={AMBER_DARK_SOFT} stroke={AMBER} stroke-width="1.2" />
                            <text x="1466" y="273" text-anchor="middle" font-family={FONT_MONO} font-size="15" font-weight="600" fill={AMBER_BRIGHT}>
                                "raw markdown"
                            </text>

                            // Scrolling raw markdown body
                            <g clip-path="url(#s1-term-clip)">
                                <g transform={Transform::translate(0.0, scroll_y)}>
                                    {line_nodes}
                                </g>
                                // Subtle bottom fade indicating endless scroll
                                <rect x="372" y="622" width="1176" height="86" fill="url(#s1-term-fade)" />
                            </g>

                            // Tiny scrollbar showing overwhelming document length
                            <rect x="1540" y="312" width="6" height="388" rx="3" fill="#1B2538" />
                            <rect x="1540" y={thumb_y} width="6" height="34" rx="3" fill="#475569" />
                        </g>
                    ))
                } else {
                    None
                }}

                // Phase B: Radial studio glow + pop ring + Official 3-sheet Brand Icon
                {if icon_op > 0.005 {
                    Some(fframes::svgr!(
                        <g>
                            <circle cx="960" cy="263" r={glow_r} fill="url(#s1-glow)" opacity={glow_op} />
                            {if ring_op > 0.005 {
                                Some(fframes::svgr!(
                                    <circle
                                        cx="960"
                                        cy="263"
                                        r={ring_r}
                                        fill="none"
                                        stroke={BRAND_BLUE_BRIGHT}
                                        stroke-width="2.5"
                                        opacity={ring_op}
                                    />
                                ))
                            } else {
                                None
                            }}
                            <g opacity={icon_op} transform={Transform::translate(0.0, icon_float)}>
                                <g transform={scale_about(960.0, 263.0, icon_scale)}>
                                    {brand_icon(870.0, 175.0, 180.0, "s1-brand")}
                                </g>
                            </g>
                        </g>
                    ))
                } else {
                    None
                }}

                // Hero Headline Line 1
                <g opacity={h1_op} transform={Transform::translate(0.0, h1_y)}>
                    <text
                        x="960"
                        y="465"
                        text-anchor="middle"
                        font-family={FONT_SANS}
                        font-size="88"
                        font-weight="800"
                        letter-spacing="-2.5"
                        fill={DARK_INK}
                    >
                        "Give your agents"
                    </text>
                </g>

                // Hero Headline Line 2
                <g opacity={h2_op} transform={Transform::translate(0.0, h2_y)}>
                    <text
                        x="960"
                        y="568"
                        text-anchor="middle"
                        font-family={FONT_SANS}
                        font-size="88"
                        font-weight="800"
                        letter-spacing="-2.5"
                        fill={BRAND_BLUE_BRIGHT}
                    >
                        "a real web library."
                    </text>
                </g>

                // Clean Subtitle
                <g opacity={sub_op} transform={Transform::translate(0.0, sub_y)}>
                    <text
                        x="960"
                        y="660"
                        text-anchor="middle"
                        font-family={FONT_SANS}
                        font-size="36"
                        font-weight="500"
                        fill={DARK_MUTED}
                    >
                        "Interactive plans, diagrams, charts & decisions — self-hosted."
                    </text>
                </g>

                // 3 Crisp Feature Pills
                {pill_nodes}
            </g>
        )
    }
}

// ===========================================================================
// SCENE 2 — PUBLISH SCENE (6.0s + Overlap::Previous(0.4) => 6.4s internal)
// ===========================================================================

#[derive(Debug)]
pub struct PublishScene;

impl Scene for PublishScene {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(6.0)
    }

    fn overlap(&self) -> Overlap {
        Overlap::Previous(0.4)
    }

    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let envelope = scene_fade(&frame, 6.4, 0.4, 0.4);

        // Header choreography
        let eyebrow_op = fade_in(&frame, 0.25);
        let title_op = fade_in(&frame, 0.28);
        let title_y = spring_val(&frame, 0.28, 24.0, 0.0, true);

        // Left Dark Terminal Window (x=120, y=260, w=720, h=480)
        let term_y = spring_val(&frame, 0.40, 50.0, 0.0, true);
        let term_op = fade_in(&frame, 0.36);

        let full_cmd = "artifact publish ./plan --slug api-redesign";
        let cmd_text = typed_text(full_cmd, t, 0.85, 1.35);
        let cmd_chars = cmd_text.chars().count() as f32;
        let caret_x = 176.0 + cmd_chars * 13.8;
        let caret_blink = if t >= 0.55 && t < 2.45 {
            if t >= 0.85 && t <= 2.22 {
                1.0
            } else if ((t * 2.6) as i32) % 2 == 0 {
                0.95
            } else {
                0.0
            }
        } else {
            0.0
        };

        // Staggered CLI output lines
        let out1_op = fade_in(&frame, 2.45);
        let out1_y = spring_val(&frame, 2.45, 12.0, 0.0, true);

        let out2_op = fade_in(&frame, 2.63);
        let out2_y = spring_val(&frame, 2.63, 12.0, 0.0, true);

        let out3_op = fade_in(&frame, 2.82);
        let out3_y = spring_val(&frame, 2.82, 12.0, 0.0, true);

        let out4_op = fade_in(&frame, 3.12);

        // Center Animated Glowing Data Conduit (x=845..1020, y=495)
        let beam_p = clamp01(ease_val(&frame, 2.35, 0.0, 1.0, &EASE_OUT_MED));
        let beam_offset = (1.0 - beam_p) * 190.0;
        let arrow_op = fade_in(&frame, 2.80);
        let badge_op = fade_in(&frame, 2.52);

        // Primary travelling pulse dot along conduit, plus gentle ambient loop after 3.4s
        let pulse_x = if t < 3.25 {
            845.0 + beam_p * 175.0
        } else {
            let cyc = ((t - 3.25) % 1.6) / 1.6;
            845.0 + cyc * 175.0
        };
        let pulse_op = if t < 2.35 {
            0.0
        } else if t < 3.05 {
            1.0
        } else if t < 3.25 {
            clamp01((3.25 - t) / 0.2)
        } else {
            let cyc = ((t - 3.25) % 1.6) / 1.6;
            (cyc * std::f32::consts::PI).sin().clamp(0.0, 1.0) * 0.85
        };

        // Right Artifact Library Browser Window (x=1025, y=260, w=775, h=480)
        let browser_scale = spring_val(&frame, 2.75, 0.92, 1.0, true).max(0.1);
        let browser_op = fade_in(&frame, 2.72);

        let card1_op = fade_in(&frame, 2.92);
        let card1_y = spring_val(&frame, 2.92, 18.0, 0.0, true);

        let card2_op = fade_in(&frame, 3.08);
        let card2_y = spring_val(&frame, 3.08, 18.0, 0.0, true);

        let card3_op = fade_in(&frame, 3.22);
        let card3_y = spring_val(&frame, 3.22, 18.0, 0.0, true);

        // Bottom Agent Rail (5 pills staggered 80ms from 3.40s, centered across x=120..1800)
        let rail_label_op = fade_in(&frame, 3.30);
        let agents: [(&str, f32, f32, &str, f32); 5] = [
            ("Claude Code", 279.0, 270.0, AMBER, 3.40),
            ("OpenCode", 577.0, 246.0, CYAN, 3.48),
            ("Codex", 851.0, 204.0, EMERALD, 3.56),
            ("Antigravity", 1083.0, 264.0, BRAND_BLUE, 3.64),
            ("MCP Server", 1375.0, 266.0, VIOLET, 3.72),
        ];

        let agent_pills: Vec<Svgr<'a>> = agents
            .into_iter()
            .map(|(name, x, w, dot, at)| {
                let py = spring_val(&frame, at, 26.0, 0.0, true);
                let pop = fade_in(&frame, at);
                fframes::svgr!(
                    <g opacity={pop} transform={Transform::translate(x, 822.0 + py)}>
                        <rect x="2" y="6" width={w} height="64" rx="32" fill="#0F172A" opacity="0.06" />
                        <rect x="0" y="0" width={w} height="64" rx="32" fill="#FFFFFF" stroke="#D5DFEE" stroke-width="1.5" />
                        <circle cx="32" cy="32" r="7" fill={dot} />
                        <text x="54" y="41" font-family={FONT_SANS} font-size="26" font-weight="600" fill={LIGHT_INK}>
                            {name}
                        </text>
                    </g>
                )
            })
            .collect();

        fframes::svgr!(
            <g opacity={envelope}>
                {aura_bg(&frame, 0.0)}
                {scene_grid(false, "s2-grid")}

                // Top chapter eyebrow + editorial title
                {eyebrow_pill("01", "ONE COMMAND · EVERY AGENT", 480.0, false, BRAND_BLUE, eyebrow_op)}
                <g opacity={title_op} transform={Transform::translate(0.0, title_y)}>
                    <text
                        x="120"
                        y="190"
                        font-family={FONT_SANS}
                        font-size="64"
                        font-weight="800"
                        letter-spacing="-2"
                        fill={LIGHT_INK}
                    >
                        "Publish straight from any coding agent."
                    </text>
                </g>

                // LEFT: Dark Terminal Window (x=120, y=260, w=720, h=480)
                <g opacity={term_op} transform={Transform::translate(0.0, term_y)}>
                    // Grounded soft shadow
                    <rect x="128" y="274" width="720" height="480" rx="18" fill="#0F172A" opacity="0.14" />
                    // Terminal body
                    <rect x="120" y="260" width="720" height="480" rx="18" fill="#0D131F" stroke="#243146" stroke-width="1.5" />
                    // Header chrome
                    <path d="M 138 260 L 822 260 Q 840 260 840 278 L 840 314 L 120 314 L 120 278 Q 120 260 138 260 Z" fill="#141C2B" />
                    <line x1="120" y1="314" x2="840" y2="314" stroke="#223045" stroke-width="1.2" />
                    // macOS dots
                    <circle cx="148" cy="287" r="6.5" fill="#EF4444" />
                    <circle cx="170" cy="287" r="6.5" fill="#F59E0B" />
                    <circle cx="192" cy="287" r="6.5" fill="#22C55E" />
                    // Terminal title
                    <text
                        x="480"
                        y="293"
                        text-anchor="middle"
                        font-family={FONT_MONO}
                        font-size="18"
                        font-weight="500"
                        fill={DARK_MUTED}
                    >
                        "agent-session — zsh"
                    </text>

                    // Context directory line
                    <text x="148" y="356" font-family={FONT_MONO} font-size="18" font-weight="500" fill="#64748B">
                        "~/workspace/api-redesign"
                    </text>
                    <rect x="424" y="338" width="68" height="24" rx="12" fill="#0F2D22" stroke="#059669" stroke-width="1" />
                    <text x="458" y="355" text-anchor="middle" font-family={FONT_MONO} font-size="14" font-weight="600" fill={EMERALD_BRIGHT}>
                        "main"
                    </text>

                    // Live typed command line
                    <text x="148" y="406" font-family={FONT_MONO} font-size="23" font-weight="700" fill={BRAND_BLUE_BRIGHT}>
                        "$"
                    </text>
                    <text x="174" y="406" font-family={FONT_MONO} font-size="23" font-weight="500" fill={DARK_INK}>
                        {cmd_text}
                    </text>
                    {if caret_blink > 0.01 {
                        Some(fframes::svgr!(
                            <rect
                                x={caret_x}
                                y="384"
                                width="11"
                                height="27"
                                rx="2"
                                fill={BRAND_BLUE_BRIGHT}
                                opacity={caret_blink}
                            />
                        ))
                    } else {
                        None
                    }}

                    // Staggered CLI output lines
                    <g opacity={out1_op} transform={Transform::translate(0.0, out1_y)}>
                        <text x="148" y="468" font-family={FONT_MONO} font-size="21" font-weight="700" fill={EMERALD_BRIGHT}>"✓"</text>
                        <text x="178" y="468" font-family={FONT_MONO} font-size="21" font-weight="400" fill="#E2E8F0">
                            "Bundled 18 files (240 KB)"
                        </text>
                    </g>

                    <g opacity={out2_op} transform={Transform::translate(0.0, out2_y)}>
                        <text x="148" y="510" font-family={FONT_MONO} font-size="21" font-weight="700" fill={EMERALD_BRIGHT}>"✓"</text>
                        <text x="178" y="510" font-family={FONT_MONO} font-size="21" font-weight="400" fill="#E2E8F0">
                            "Published api-redesign (v1)"
                        </text>
                    </g>

                    <g opacity={out3_op} transform={Transform::translate(0.0, out3_y)}>
                        <rect x="142" y="534" width="664" height="44" rx="10" fill="#152544" stroke="#286AFA" stroke-width="1.2" />
                        <text x="158" y="563" font-family={FONT_MONO} font-size="21" font-weight="700" fill={BRAND_BLUE_BRIGHT}>"→"</text>
                        <text x="188" y="563" font-family={FONT_MONO} font-size="21" font-weight="600" fill={BRAND_BLUE_BRIGHT}>
                            "https://artifacts.team/api-redesign/"
                        </text>
                    </g>

                    <g opacity={out4_op}>
                        <circle cx="155" cy="622" r="5" fill={EMERALD_BRIGHT} />
                        <text x="174" y="629" font-family={FONT_MONO} font-size="18" font-weight="500" fill={DARK_MUTED}>
                            "Live in library · 0 lint warnings"
                        </text>
                    </g>

                    // Bottom terminal status bar
                    <line x1="120" y1="690" x2="840" y2="690" stroke="#1E293B" stroke-width="1.2" />
                    <text x="148" y="721" font-family={FONT_MONO} font-size="16" font-weight="500" fill="#64748B">
                        "artifact CLI v0.18.1"
                    </text>
                    <text x="812" y="721" text-anchor="end" font-family={FONT_MONO} font-size="16" font-weight="500" fill="#64748B">
                        "profile: team"
                    </text>
                </g>

                // CENTER: Animated Glowing Data Conduit (x=845..1020, y=495)
                <g opacity={term_op}>
                    // Subtle guide rail
                    <path
                        d="M 845 495 C 910 495, 950 495, 1020 495"
                        fill="none"
                        stroke="#CBD5E1"
                        stroke-width="3"
                        stroke-dasharray="5 7"
                        opacity="0.7"
                    />
                    // Soft glow aura path
                    {if beam_p > 0.005 {
                        Some(fframes::svgr!(
                            <g>
                                <path
                                    d="M 845 495 C 910 495, 950 495, 1020 495"
                                    fill="none"
                                    stroke={BRAND_BLUE_BRIGHT}
                                    stroke-width="12"
                                    stroke-linecap="round"
                                    stroke-dasharray="190"
                                    stroke-dashoffset={beam_offset}
                                    opacity="0.24"
                                />
                                <path
                                    d="M 845 495 C 910 495, 950 495, 1020 495"
                                    fill="none"
                                    stroke={BRAND_BLUE}
                                    stroke-width="4"
                                    stroke-linecap="round"
                                    stroke-dasharray="190"
                                    stroke-dashoffset={beam_offset}
                                />
                            </g>
                        ))
                    } else {
                        None
                    }}
                    // Endpoint arrowhead
                    <polygon points="1024,495 1009,486 1009,504" fill={BRAND_BLUE} opacity={arrow_op} />
                    // Travelling energy pulse dot
                    {if pulse_op > 0.01 {
                        Some(fframes::svgr!(
                            <g opacity={pulse_op}>
                                <circle cx={pulse_x} cy="495" r="14" fill={BRAND_BLUE_BRIGHT} opacity="0.32" />
                                <circle cx={pulse_x} cy="495" r="6" fill="#FFFFFF" stroke={BRAND_BLUE} stroke-width="2.5" />
                            </g>
                        ))
                    } else {
                        None
                    }}
                    // Floating transfer badge
                    <g opacity={badge_op} transform="translate(886, 444)">
                        <rect x="0" y="0" width="94" height="30" rx="15" fill={BRAND_BLUE_SOFT} stroke="#BFDBFE" stroke-width="1.2" />
                        <text x="47" y="20" text-anchor="middle" font-family={FONT_MONO} font-size="14" font-weight="600" fill={BRAND_BLUE}>
                            "HTTPS"
                        </text>
                    </g>
                </g>

                // RIGHT: Artifact Library Browser Window (x=1025, y=260, w=775, h=480)
                <g opacity={browser_op} transform={scale_about(1412.0, 500.0, browser_scale)}>
                    // Grounded shadow
                    <rect x="1033" y="274" width="775" height="480" rx="18" fill="#0F172A" opacity="0.10" />
                    // Main browser shell
                    <rect x="1025" y="260" width="775" height="480" rx="18" fill="#FFFFFF" stroke="#D5DFEE" stroke-width="1.5" />
                    // Browser top bar
                    <path d="M 1043 260 L 1782 260 Q 1800 260 1800 278 L 1800 314 L 1025 314 L 1025 278 Q 1025 260 1043 260 Z" fill="#F8FAFC" />
                    <line x1="1025" y1="314" x2="1800" y2="314" stroke="#E2E8F0" stroke-width="1.2" />
                    // Neutral window controls
                    <circle cx="1053" cy="287" r="5.5" fill="#CBD5E1" />
                    <circle cx="1072" cy="287" r="5.5" fill="#CBD5E1" />
                    <circle cx="1091" cy="287" r="5.5" fill="#CBD5E1" />
                    // URL address pill
                    <rect x="1126" y="271" width="546" height="32" rx="16" fill="#FFFFFF" stroke="#DCE3EE" stroke-width="1.2" />
                    <circle cx="1146" cy="287" r="4.5" fill={EMERALD} />
                    <text x="1162" y="293" font-family={FONT_MONO} font-size="16" font-weight="500" fill="#334155">
                        "artifacts.team/api-redesign/"
                    </text>
                    // Live indicator pill
                    <rect x="1694" y="273" width="84" height="28" rx="14" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1.2" />
                    <circle cx="1712" cy="287" r="4" fill={EMERALD} />
                    <text x="1724" y="292" font-family={FONT_SANS} font-size="14" font-weight="700" fill={EMERALD}>
                        "LIVE"
                    </text>

                    // Library header inside browser
                    {brand_icon(1055.0, 326.0, 36.0, "s2-mini")}
                    <text x="1104" y="352" font-family={FONT_SANS} font-size="22" font-weight="700" fill={LIGHT_INK}>
                        "Artifact Library"
                    </text>
                    <rect x="1552" y="330" width="96" height="30" rx="15" fill={BRAND_BLUE_SOFT} />
                    <text x="1600" y="350" text-anchor="middle" font-family={FONT_SANS} font-size="15" font-weight="600" fill={BRAND_BLUE}>
                        "Catalog"
                    </text>
                    <rect x="1658" y="330" width="112" height="30" rx="15" fill="#F1F5F9" />
                    <text x="1714" y="350" text-anchor="middle" font-family={FONT_SANS} font-size="15" font-weight="600" fill={LIGHT_MUTED}>
                        "3 published"
                    </text>

                    // Card 1 — Featured newly published artifact
                    <g opacity={card1_op} transform={Transform::translate(0.0, card1_y)}>
                        <rect x="1055" y="382" width="715" height="118" rx="14" fill="#F8FBFF" stroke={BRAND_BLUE} stroke-width="1.8" />
                        <rect x="1055" y="398" width="5" height="86" rx="2.5" fill={BRAND_BLUE} />
                        <text x="1080" y="421" font-family={FONT_SANS} font-size="23" font-weight="700" fill={LIGHT_INK}>
                            "API Redesign Plan"
                        </text>
                        <rect x="1308" y="400" width="42" height="26" rx="13" fill={BRAND_BLUE_SOFT} stroke="#BFDBFE" stroke-width="1" />
                        <text x="1329" y="418" text-anchor="middle" font-family={FONT_MONO} font-size="14" font-weight="700" fill={BRAND_BLUE}>
                            "v1"
                        </text>
                        <text x="1080" y="448" font-family={FONT_SANS} font-size="16" font-weight="500" fill={LIGHT_MUTED}>
                            "api-redesign · 18 files · Published just now"
                        </text>
                        // Tags row
                        <rect x="1080" y="462" width="76" height="26" rx="13" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1" />
                        <circle cx="1096" cy="475" r="4" fill={EMERALD} />
                        <text x="1108" y="480" font-family={FONT_SANS} font-size="14" font-weight="600" fill={EMERALD}>"Live"</text>

                        <rect x="1166" y="462" width="118" height="26" rx="13" fill={BRAND_BLUE_SOFT} stroke="#BFDBFE" stroke-width="1" />
                        <text x="1225" y="480" text-anchor="middle" font-family={FONT_SANS} font-size="14" font-weight="600" fill={BRAND_BLUE}>
                            "3 decisions"
                        </text>

                        // Mini schematic document preview on right side of card
                        <rect x="1624" y="400" width="126" height="82" rx="8" fill="#FFFFFF" stroke="#DCE3EE" stroke-width="1.2" />
                        <rect x="1636" y="412" width="58" height="7" rx="3.5" fill={BRAND_BLUE} opacity="0.85" />
                        <rect x="1636" y="425" width="96" height="5" rx="2.5" fill="#CBD5E1" />
                        <rect x="1636" y="438" width="44" height="32" rx="5" fill={BRAND_BLUE_SOFT} stroke="#93C5FD" stroke-width="1" />
                        <rect x="1688" y="438" width="50" height="14" rx="4" fill={CYAN_SOFT} stroke="#67E8F9" stroke-width="1" />
                        <rect x="1688" y="456" width="50" height="14" rx="4" fill={VIOLET_SOFT} stroke="#C4B5FD" stroke-width="1" />
                    </g>

                    // Card 2 — Architecture Tour
                    <g opacity={card2_op} transform={Transform::translate(0.0, card2_y)}>
                        <rect x="1055" y="514" width="715" height="92" rx="14" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5" />
                        <text x="1080" y="551" font-family={FONT_SANS} font-size="22" font-weight="700" fill={LIGHT_INK}>
                            "Architecture Tour"
                        </text>
                        <rect x="1294" y="531" width="42" height="25" rx="12.5" fill="#F1F5F9" />
                        <text x="1315" y="548" text-anchor="middle" font-family={FONT_MONO} font-size="14" font-weight="600" fill={LIGHT_MUTED}>
                            "v3"
                        </text>
                        <text x="1080" y="581" font-family={FONT_SANS} font-size="16" font-weight="500" fill={LIGHT_MUTED}>
                            "Mermaid + ELK diagrams · Auto Light & Dark"
                        </text>
                        <rect x="1604" y="544" width="144" height="30" rx="15" fill={BRAND_BLUE_SOFT} stroke="#BFDBFE" stroke-width="1" />
                        <text x="1676" y="564" text-anchor="middle" font-family={FONT_SANS} font-size="15" font-weight="600" fill={BRAND_BLUE}>
                            "Recommended"
                        </text>
                    </g>

                    // Card 3 — Q4 Ops Report
                    <g opacity={card3_op} transform={Transform::translate(0.0, card3_y)}>
                        <rect x="1055" y="620" width="715" height="92" rx="14" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5" />
                        <text x="1080" y="657" font-family={FONT_SANS} font-size="22" font-weight="700" fill={LIGHT_INK}>
                            "Q4 Ops Report"
                        </text>
                        <rect x="1256" y="637" width="42" height="25" rx="12.5" fill="#F1F5F9" />
                        <text x="1277" y="654" text-anchor="middle" font-family={FONT_MONO} font-size="14" font-weight="600" fill={LIGHT_MUTED}>
                            "v2"
                        </text>
                        <text x="1080" y="687" font-family={FONT_SANS} font-size="16" font-weight="500" fill={LIGHT_MUTED}>
                            "ECharts telemetry · Cost breakdown · 4 risks"
                        </text>
                        <rect x="1620" y="650" width="128" height="30" rx="15" fill={AMBER_SOFT} stroke="#FDE68A" stroke-width="1" />
                        <text x="1684" y="670" text-anchor="middle" font-family={FONT_SANS} font-size="15" font-weight="600" fill={AMBER_TEXT}>
                            "3 decisions"
                        </text>
                    </g>
                </g>

                // BOTTOM AGENT RAIL (y=810+)
                <text
                    x="960"
                    y="798"
                    text-anchor="middle"
                    font-family={FONT_SANS}
                    font-size="17"
                    font-weight="600"
                    letter-spacing="1.8"
                    fill={LIGHT_MUTED}
                    opacity={rail_label_op}
                >
                    "WORKS WITH EVERY CODING AGENT & MCP CLIENT"
                </text>
                {agent_pills}
            </g>
        )
    }
}

// ===========================================================================
// SCENE 3 — DIAGRAM SCENE (7.0s + Overlap::Previous(0.4) => 7.4s internal)
// Signature WOW Moment: Diagonal Light -> Dark Curtain Wipe at 4.2s..5.25s
// ===========================================================================

#[derive(Debug)]
pub struct DiagramScene;

impl Scene for DiagramScene {
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(7.0)
    }

    fn overlap(&self) -> Overlap {
        Overlap::Previous(0.4)
    }

    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let envelope = scene_fade(&frame, 7.4, 0.4, 0.4);

        // Diagonal curtain wipe from x = -240 across to x = 2240 starting at t = 4.20s
        let wipe_p = clamp01(ease_val(&frame, 4.20, 0.0, 1.0, &EASE_IN_OUT_LONG));
        let lead_x = -240.0 + wipe_p * 2480.0;
        let top_x = lead_x + 140.0;
        let bot_x = lead_x - 140.0;
        let clip_poly = format!("-300,0 {top_x:.1},0 {bot_x:.1},1080 -300,1080");

        if wipe_p <= 0.001 {
            fframes::svgr!(
                <g opacity={envelope}>
                    {render_diagram_stage(&frame, false)}
                </g>
            )
        } else if wipe_p >= 0.999 {
            fframes::svgr!(
                <g opacity={envelope}>
                    {render_diagram_stage(&frame, true)}
                </g>
            )
        } else {
            fframes::svgr!(
                <g opacity={envelope}>
                    <defs>
                        <clipPath id="s3-dark-wipe">
                            <polygon points={clip_poly} />
                        </clipPath>
                    </defs>

                    // Base layer: Crisp Light Editorial
                    {render_diagram_stage(&frame, false)}

                    // Clipped top layer: Deep Studio Dark Mode sweeping diagonally left -> right
                    <g clip-path="url(#s3-dark-wipe)">
                        {render_diagram_stage(&frame, true)}
                    </g>

                    // Glowing diagonal sweep seam gliding right along the wipe boundary
                    <line x1={top_x} y1="0" x2={bot_x} y2="1080" stroke={BRAND_BLUE} stroke-width="26" opacity="0.22" />
                    <line x1={top_x} y1="0" x2={bot_x} y2="1080" stroke={BRAND_BLUE_BRIGHT} stroke-width="9" opacity="0.58" />
                    <line x1={top_x} y1="0" x2={bot_x} y2="1080" stroke="#E0F2FE" stroke-width="2.6" opacity="0.95" />
                </g>
            )
        }
    }
}

/// Parametric position along Edge 3 (Classifier -> inter-zone corridor -> WAL desk.sqlite)
/// for the subtle live data packet dot (which passes cleanly behind Zone B's elevated pill).
fn edge3_point(p: f32) -> (f32, f32) {
    let total = 68.0 + 1033.0 + 108.0;
    let d = clamp01(p) * total;
    if d <= 68.0 {
        (1458.0, 532.0 + d)
    } else if d <= 68.0 + 1033.0 {
        (1458.0 - (d - 68.0), 600.0)
    } else {
        (425.0, 600.0 + (d - 68.0 - 1033.0))
    }
}

/// Shared Light/Dark renderer for Scene 3 so the diagonal wipe reveals an
/// identically animated, perfectly registered dark-mode counterpart.
fn render_diagram_stage<'a>(frame: &Frame, dark: bool) -> Svgr<'a> {
    let t = frame.seconds();

    // Theme tokens
    let ink = if dark { DARK_INK } else { LIGHT_INK };
    let muted = if dark { DARK_MUTED } else { LIGHT_MUTED };
    let card_bg = if dark { "#111824" } else { "#FFFFFF" };
    let card_bd = if dark { "#263348" } else { "#D7E0EE" };
    let bar_bg = if dark { "#151E2E" } else { "#F8FAFC" };
    let btn_bg = if dark { "#1C273B" } else { "#FFFFFF" };
    let btn_bd = if dark { "#2E3E59" } else { "#DCE3EE" };
    let zone_a_bg = if dark { "#151E2E" } else { "#F8FAFC" };
    let zone_b_bg = if dark { "#131C2B" } else { "#F4F7FC" };
    let zone_bd = if dark { "#2C3D58" } else { "#CBD5E1" };
    let pill_bg = if dark { "#192437" } else { "#FFFFFF" };
    let pill_bd = if dark { "#364A6B" } else { "#CBD5E1" };
    let edge_stroke = if dark { "#64748B" } else { "#94A3B8" };
    let edge_accent = if dark { BRAND_BLUE_BRIGHT } else { BRAND_BLUE };
    let chip_bg = if dark { "#172235" } else { "#FFFFFF" };
    let chip_bd = if dark { "#334766" } else { "#CBD5E1" };

    // Semantic role colors (v0.18.1 exact palette)
    let blue_stroke = if dark { BRAND_BLUE_BRIGHT } else { BRAND_BLUE };
    let blue_fill = if dark { BRAND_BLUE_DARK_SOFT } else { BRAND_BLUE_SOFT };
    let blue_txt = if dark { "#DBEAFE" } else { "#1E40AF" };

    let cyan_stroke = if dark { CYAN_BRIGHT } else { CYAN };
    let cyan_fill = if dark { CYAN_DARK_SOFT } else { CYAN_SOFT };
    let cyan_txt = if dark { CYAN_DARK_TEXT } else { CYAN_TEXT };

    let violet_stroke = if dark { VIOLET_BRIGHT } else { VIOLET };
    let violet_fill = if dark { VIOLET_DARK_SOFT } else { VIOLET_SOFT };
    let violet_cap = if dark { "#322354" } else { "#EDE9FE" };
    let violet_txt = if dark { VIOLET_DARK_TEXT } else { VIOLET_TEXT };

    let amber_stroke = if dark { AMBER_BRIGHT } else { AMBER };
    let amber_fill = if dark { AMBER_DARK_SOFT } else { AMBER_SOFT };
    let amber_txt = if dark { AMBER_DARK_TEXT } else { AMBER_TEXT };

    let slate_stroke = if dark { SLATE_BRIGHT } else { SLATE };
    let slate_fill = if dark { SLATE_DARK_SOFT } else { SLATE_SOFT };
    let slate_txt = if dark { "#E2E8F0" } else { "#334155" };

    // Entrances & motion
    let eyebrow_op = fade_in(frame, 0.20);
    let title_op = fade_in(frame, 0.24);
    let title_y = spring_val(frame, 0.24, 22.0, 0.0, true);

    let card_op = fade_in(frame, 0.34);
    let card_y = spring_val(frame, 0.34, 34.0, 0.0, true);

    // Subtle ambient zoom micro-push (1.00 -> 1.03) around diagram viewport center
    let diag_zoom = 1.0 + 0.03 * clamp01((t - 0.80) / 6.20);

    // Layer 1 & 3 (Clusters & Floating Pills)
    let zone_a_op = fade_in(frame, 0.58);
    let zone_b_op = fade_in(frame, 0.74);

    // Layer 4 (Nodes staggered spring pops)
    let n1_s = spring_val(frame, 0.94, 0.88, 1.0, true).max(0.1);
    let n1_op = fade_in(frame, 0.92);

    let n2_s = spring_val(frame, 1.08, 0.88, 1.0, true).max(0.1);
    let n2_op = fade_in(frame, 1.06);

    let n3_s = spring_val(frame, 1.22, 0.88, 1.0, true).max(0.1);
    let n3_op = fade_in(frame, 1.20);

    let n4_s = spring_val(frame, 1.36, 0.88, 1.0, true).max(0.1);
    let n4_op = fade_in(frame, 1.34);

    let n5_s = spring_val(frame, 1.48, 0.88, 1.0, true).max(0.1);
    let n5_op = fade_in(frame, 1.46);

    let n6_s = spring_val(frame, 1.60, 0.88, 1.0, true).max(0.1);
    let n6_op = fade_in(frame, 1.58);

    // Layer 2 (Animated stroke-drawn edges 1.60s..2.65s)
    let e1_p = clamp01(ease_val(frame, 1.62, 0.0, 1.0, &EASE_OUT_MED));
    let e2_p = clamp01(ease_val(frame, 1.78, 0.0, 1.0, &EASE_OUT_MED));
    let e3_p = clamp01(ease_val(frame, 1.92, 0.0, 1.0, &EASE_IN_OUT_MED));
    let e4_p = clamp01(ease_val(frame, 2.22, 0.0, 1.0, &EASE_OUT_MED));
    let e5_p = clamp01(ease_val(frame, 2.38, 0.0, 1.0, &EASE_OUT_MED));
    let e6_p = clamp01(ease_val(frame, 2.10, 0.0, 1.0, &EASE_OUT_MED));

    let e1_off = (1.0 - e1_p) * 164.0;
    let e2_off = (1.0 - e2_p) * 164.0;
    let e3_off = (1.0 - e3_p) * 1240.0;
    let e4_off = (1.0 - e4_p) * 172.0;
    let e5_off = (1.0 - e5_p) * 164.0;
    let e6_y2 = 532.0 + e6_p * 192.0;

    // Live data pulse gliding along Edge 3 after draw-on finishes (passes behind Zone B pill!)
    let flow_cyc = if t > 2.75 {
        ((t - 2.75) % 2.1) / 2.1
    } else {
        0.0
    };
    let (flow_x, flow_y) = edge3_point(flow_cyc);
    let flow_op = if t > 2.75 {
        (flow_cyc * std::f32::consts::PI).sin().clamp(0.0, 1.0) * 0.92
    } else {
        0.0
    };

    let chip1_op = fade_in(frame, 2.34);
    let chip2_op = fade_in(frame, 2.52);
    let chip3_op = fade_in(frame, 2.66);

    let grid_id: &'static str = if dark { "s3-dk-grid" } else { "s3-lt-grid" };
    let clip_id: &'static str = if dark {
        "s3-dk-diag-clip"
    } else {
        "s3-lt-diag-clip"
    };
    let clip_ref: &'static str = if dark {
        "url(#s3-dk-diag-clip)"
    } else {
        "url(#s3-lt-diag-clip)"
    };

    // Theme badge (top-right, x=1596..1800, y=62..106) with crisp vector sun/moon icon
    let theme_badge: Svgr<'a> = if dark {
        fframes::svgr!(
            <g opacity={eyebrow_op} transform="translate(1596, 62)">
                <rect x="0" y="0" width="204" height="44" rx="22" fill="#161E2C" stroke="#334766" stroke-width="1.5" />
                // Vector crescent moon icon
                <path
                    d="M 32 14 A 8.5 8.5 0 1 0 38.5 28.5 A 6.8 6.8 0 1 1 32 14 Z"
                    fill={BRAND_BLUE_BRIGHT}
                />
                <text x="54" y="29" font-family={FONT_SANS} font-size="20" font-weight="700" fill={DARK_INK}>
                    "Dark"
                </text>
                <rect x="122" y="10" width="66" height="24" rx="12" fill={BRAND_BLUE_DARK_SOFT} />
                <text x="155" y="27" text-anchor="middle" font-family={FONT_MONO} font-size="13" font-weight="700" fill={BRAND_BLUE_BRIGHT}>
                    "AUTO"
                </text>
            </g>
        )
    } else {
        fframes::svgr!(
            <g opacity={eyebrow_op} transform="translate(1596, 62)">
                <rect x="0" y="0" width="204" height="44" rx="22" fill="#FFFFFF" stroke="#DCE3EE" stroke-width="1.5" />
                // Vector sun icon
                <circle cx="29" cy="22" r="5" fill={AMBER} />
                <line x1="29" y1="12" x2="29" y2="14.5" stroke={AMBER} stroke-width="2" stroke-linecap="round" />
                <line x1="29" y1="29.5" x2="29" y2="32" stroke={AMBER} stroke-width="2" stroke-linecap="round" />
                <line x1="19" y1="22" x2="21.5" y2="22" stroke={AMBER} stroke-width="2" stroke-linecap="round" />
                <line x1="36.5" y1="22" x2="39" y2="22" stroke={AMBER} stroke-width="2" stroke-linecap="round" />
                <line x1="22" y1="15" x2="23.8" y2="16.8" stroke={AMBER} stroke-width="2" stroke-linecap="round" />
                <line x1="34.2" y1="27.2" x2="36" y2="29" stroke={AMBER} stroke-width="2" stroke-linecap="round" />
                <line x1="36" y1="15" x2="34.2" y2="16.8" stroke={AMBER} stroke-width="2" stroke-linecap="round" />
                <line x1="23.8" y1="27.2" x2="22" y2="29" stroke={AMBER} stroke-width="2" stroke-linecap="round" />
                <text x="52" y="29" font-family={FONT_SANS} font-size="20" font-weight="700" fill={LIGHT_INK}>
                    "Light"
                </text>
                <rect x="122" y="10" width="66" height="24" rx="12" fill={BRAND_BLUE_SOFT} />
                <text x="155" y="27" text-anchor="middle" font-family={FONT_MONO} font-size="13" font-weight="700" fill={BRAND_BLUE}>
                    "AUTO"
                </text>
            </g>
        )
    };

    // Toolbar left buttons
    let left_btns: [(&str, f32, f32, bool); 7] = [
        ("Fit", 144.0, 52.0, false),
        ("100%", 204.0, 72.0, false),
        ("+", 284.0, 36.0, false),
        ("−", 326.0, 36.0, false),
        ("96%", 370.0, 66.0, true),
        ("SVG", 448.0, 62.0, false),
        ("PNG", 518.0, 62.0, false),
    ];

    let toolbar_left: Vec<Svgr<'a>> = left_btns
        .into_iter()
        .map(|(lbl, x, w, is_readout)| {
            let fill = if is_readout {
                if dark { "#111824" } else { "#EEF2F8" }
            } else {
                btn_bg
            };
            let txt_fill = if is_readout { muted } else { ink };
            let cx = x + w * 0.5;
            fframes::svgr!(
                <g>
                    <rect x={x} y="254" width={w} height="36" rx="9" fill={fill} stroke={btn_bd} stroke-width="1.2" />
                    <text
                        x={cx}
                        y="278"
                        text-anchor="middle"
                        font-family={FONT_MONO}
                        font-size="15"
                        font-weight="600"
                        fill={txt_fill}
                    >
                        {lbl}
                    </text>
                </g>
            )
        })
        .collect();

    // v0.18.1 Top-Bar Role Legend Pill items
    let legend_items: [(&str, &str, f32); 5] = [
        ("Frontend", blue_stroke, 686.0),
        ("Backend", cyan_stroke, 834.0),
        ("Database", violet_stroke, 976.0),
        ("Security", amber_stroke, 1128.0),
        ("External", slate_stroke, 1272.0),
    ];

    let legend_nodes: Vec<Svgr<'a>> = legend_items
        .into_iter()
        .map(|(lbl, swatch, x)| {
            fframes::svgr!(
                <g>
                    <rect x={x} y="265" width="14" height="14" rx="3.5" fill={swatch} />
                    <text x={x + 22.0} y="278" font-family={FONT_SANS} font-size="16" font-weight="600" fill={ink}>
                        {lbl}
                    </text>
                </g>
            )
        })
        .collect();

    fframes::svgr!(
        <g>
            <defs>
                <clipPath id={clip_id}>
                    <rect x="136" y="312" width="1648" height="660" rx="12" />
                </clipPath>
            </defs>

            {aura_bg(frame, if dark { 1.0 } else { 0.0 })}
            {scene_grid(dark, grid_id)}

            // Top Header
            {eyebrow_pill("02", "MERMAID 12 + ELK · AUTO LIGHT & DARK", 580.0, dark, cyan_stroke, eyebrow_op)}
            {theme_badge}

            <g opacity={title_op} transform={Transform::translate(0.0, title_y)}>
                <text
                    x="120"
                    y="188"
                    font-family={FONT_SANS}
                    font-size="60"
                    font-weight="800"
                    letter-spacing="-1.8"
                    fill={ink}
                >
                    "Architecture diagrams that stay crisp."
                </text>
            </g>

            // Main Diagram Card Frame (x=120, y=236, w=1680, h=750)
            <g opacity={card_op} transform={Transform::translate(0.0, card_y)}>
                // Soft depth shadow
                <rect
                    x="128"
                    y="248"
                    width="1680"
                    height="750"
                    rx="20"
                    fill={if dark { "#04070D" } else { "#0F172A" }}
                    opacity={if dark { "0.48" } else { "0.08" }}
                />
                // Card shell
                <rect x="120" y="236" width="1680" height="750" rx="20" fill={card_bg} stroke={card_bd} stroke-width="1.5" />

                // Top Diagram Toolbar
                <path d="M 140 236 L 1780 236 Q 1800 236 1800 256 L 1800 308 L 120 308 L 120 256 Q 120 236 140 236 Z" fill={bar_bg} />
                <line x1="120" y1="308" x2="1800" y2="308" stroke={card_bd} stroke-width="1.2" />

                {toolbar_left}

                // Center Role Legend Pill
                <rect x="662" y="252" width="756" height="40" rx="20" fill={btn_bg} stroke={btn_bd} stroke-width="1.2" />
                {legend_nodes}

                // Right Toolbar Pills ([Full] [<>])
                <rect x="1648" y="254" width="64" height="36" rx="9" fill={btn_bg} stroke={btn_bd} stroke-width="1.2" />
                <text x="1680" y="278" text-anchor="middle" font-family={FONT_SANS} font-size="15" font-weight="600" fill={ink}>
                    "Full"
                </text>
                <rect x="1720" y="254" width="56" height="36" rx="9" fill={btn_bg} stroke={btn_bd} stroke-width="1.2" />
                <text x="1748" y="278" text-anchor="middle" font-family={FONT_MONO} font-size="15" font-weight="600" fill={ink}>
                    "<>"
                </text>

                // Interactive Vector Architecture Diagram Viewport
                <g clip-path={clip_ref}>
                    <g transform={scale_about(960.0, 642.0, diag_zoom)}>

                        // ===================================================
                        // LAYER 1 — CLUSTERS (translucent rounded zone boxes)
                        // ===================================================
                        <g opacity={zone_a_op}>
                            <rect
                                x="185"
                                y="380"
                                width="1550"
                                height="190"
                                rx="16"
                                fill={zone_a_bg}
                                fill-opacity="0.88"
                                stroke={zone_bd}
                                stroke-width="1.6"
                            />
                        </g>
                        <g opacity={zone_b_op}>
                            <rect
                                x="185"
                                y="645"
                                width="1550"
                                height="270"
                                rx="16"
                                fill={zone_b_bg}
                                fill-opacity="0.88"
                                stroke={zone_bd}
                                stroke-width="1.6"
                            />
                        </g>

                        // ===================================================
                        // LAYER 2 — EDGE PATHS (passes cleanly UNDER Zone B's
                        // elevated floating pill at x=215..661, y=627..663!)
                        // ===================================================

                        // Edge 1: External Feeds -> HTML Scrub & Dedup
                        {if e1_p > 0.005 {
                            Some(fframes::svgr!(
                                <g>
                                    <path
                                        d="M 605 481 L 767 481"
                                        fill="none"
                                        stroke={edge_stroke}
                                        stroke-width="2.6"
                                        stroke-linecap="round"
                                        stroke-dasharray="164"
                                        stroke-dashoffset={e1_off}
                                    />
                                    <polygon points="775,481 762,474 762,488" fill={edge_stroke} opacity={clamp01((e1_p - 0.72) / 0.28)} />
                                </g>
                            ))
                        } else {
                            None
                        }}

                        // Edge 2: HTML Scrub & Dedup -> Zero-Tool Classifier
                        {if e2_p > 0.005 {
                            Some(fframes::svgr!(
                                <g>
                                    <path
                                        d="M 1145 481 L 1307 481"
                                        fill="none"
                                        stroke={edge_stroke}
                                        stroke-width="2.6"
                                        stroke-linecap="round"
                                        stroke-dasharray="164"
                                        stroke-dashoffset={e2_off}
                                    />
                                    <polygon points="1315,481 1302,474 1302,488" fill={edge_stroke} opacity={clamp01((e2_p - 0.72) / 0.28)} />
                                </g>
                            ))
                        } else {
                            None
                        }}

                        // Edge 3: Zero-Tool Classifier -> WAL desk.sqlite
                        // Routes cleanly along the inter-zone corridor and drops vertically
                        // at x=425 RIGHT BEHIND Zone B's elevated floating pill!
                        {if e3_p > 0.005 {
                            Some(fframes::svgr!(
                                <g>
                                    <path
                                        d="M 1458 532 L 1458 584 Q 1458 600 1442 600 L 441 600 Q 425 600 425 616 L 425 708"
                                        fill="none"
                                        stroke={edge_accent}
                                        stroke-width="3"
                                        stroke-linecap="round"
                                        stroke-dasharray="1240"
                                        stroke-dashoffset={e3_off}
                                    />
                                    <polygon points="425,716 418,702 432,702" fill={edge_accent} opacity={clamp01((e3_p - 0.85) / 0.15)} />
                                </g>
                            ))
                        } else {
                            None
                        }}

                        // Edge 6: Secondary vertical attestation path (Classifier -> Ed25519 Signer)
                        {if e6_p > 0.005 {
                            Some(fframes::svgr!(
                                <g>
                                    <line
                                        x1="1536"
                                        y1="532"
                                        x2="1536"
                                        y2={e6_y2}
                                        stroke={amber_stroke}
                                        stroke-width="2.4"
                                        stroke-dasharray="7 6"
                                        opacity="0.82"
                                    />
                                    <polygon points="1536,732 1529,719 1543,719" fill={amber_stroke} opacity={clamp01((e6_p - 0.75) / 0.25)} />
                                </g>
                            ))
                        } else {
                            None
                        }}

                        // Subtle live data pulse travelling along Edge 3 (passes cleanly BEHIND Zone B pill!)
                        {if flow_op > 0.01 {
                            Some(fframes::svgr!(
                                <g opacity={flow_op}>
                                    <circle cx={flow_x} cy={flow_y} r="10" fill={edge_accent} opacity="0.28" />
                                    <circle cx={flow_x} cy={flow_y} r="4.5" fill="#FFFFFF" stroke={edge_accent} stroke-width="2" />
                                </g>
                            ))
                        } else {
                            None
                        }}

                        // Edge 4: WAL desk.sqlite -> Cockpit SPA
                        {if e4_p > 0.005 {
                            Some(fframes::svgr!(
                                <g>
                                    <path
                                        d="M 595 788 L 767 788"
                                        fill="none"
                                        stroke={edge_stroke}
                                        stroke-width="2.6"
                                        stroke-linecap="round"
                                        stroke-dasharray="172"
                                        stroke-dashoffset={e4_off}
                                    />
                                    <polygon points="775,788 762,781 762,795" fill={edge_stroke} opacity={clamp01((e4_p - 0.72) / 0.28)} />
                                </g>
                            ))
                        } else {
                            None
                        }}

                        // Edge 5: Cockpit SPA -> Ed25519 Signer
                        {if e5_p > 0.005 {
                            Some(fframes::svgr!(
                                <g>
                                    <path
                                        d="M 1145 788 L 1307 788"
                                        fill="none"
                                        stroke={edge_stroke}
                                        stroke-width="2.6"
                                        stroke-linecap="round"
                                        stroke-dasharray="164"
                                        stroke-dashoffset={e5_off}
                                    />
                                    <polygon points="1315,788 1302,781 1302,795" fill={edge_stroke} opacity={clamp01((e5_p - 0.72) / 0.28)} />
                                </g>
                            ))
                        } else {
                            None
                        }}

                        // Edge Label Chips
                        <g opacity={chip1_op}>
                            <rect x="886" y="584" width="148" height="32" rx="16" fill={chip_bg} stroke={edge_accent} stroke-width="1.3" />
                            <text x="960" y="605" text-anchor="middle" font-family={FONT_MONO} font-size="14" font-weight="600" fill={edge_accent}>
                                "Signed JSON"
                            </text>
                        </g>

                        <g opacity={chip2_op}>
                            <rect x="615" y="744" width="132" height="30" rx="15" fill={chip_bg} stroke={chip_bd} stroke-width="1.2" />
                            <text x="681" y="764" text-anchor="middle" font-family={FONT_MONO} font-size="14" font-weight="600" fill={muted}>
                                "18ms Query"
                            </text>
                        </g>

                        <g opacity={chip3_op}>
                            <rect x="1176" y="744" width="106" height="30" rx="15" fill={chip_bg} stroke={chip_bd} stroke-width="1.2" />
                            <text x="1229" y="764" text-anchor="middle" font-family={FONT_MONO} font-size="14" font-weight="600" fill={muted}>
                                "Approve"
                            </text>
                        </g>

                        // ===================================================
                        // LAYER 3 — KIT-CLUSTER-PILLS (ELEVATED ABOVE ARROWS!)
                        // ===================================================
                        <g opacity={zone_a_op}>
                            <rect x="215" y="362" width="414" height="36" rx="18" fill={pill_bg} stroke={pill_bd} stroke-width="1.5" />
                            <circle cx="236" cy="380" r="5" fill={cyan_stroke} />
                            <text x="252" y="386" font-family={FONT_SANS} font-size="17" font-weight="700" fill={ink}>
                                "1. Zone A · Ingestion & Quarantine"
                            </text>
                        </g>

                        <g opacity={zone_b_op}>
                            // Straddles top-left border of Zone B directly OVER Edge 3 at x=425
                            <rect x="215" y="627" width="444" height="36" rx="18" fill={pill_bg} stroke={pill_bd} stroke-width="1.5" />
                            <circle cx="236" cy="645" r="5" fill={blue_stroke} />
                            <text x="252" y="651" font-family={FONT_SANS} font-size="17" font-weight="700" fill={ink}>
                                "2. Zone B · Control Plane & Execution"
                            </text>
                        </g>

                        // ===================================================
                        // LAYER 4 — NODES (staggered spring pops, v0.18.1 roles)
                        // ===================================================

                        // Node 1: External Feeds (SLATE — external)
                        <g opacity={n1_op} transform={scale_about(425.0, 481.0, n1_s)}>
                            <rect x="245" y="430" width="360" height="102" rx="14" fill={slate_fill} stroke={slate_stroke} stroke-width="2" />
                            <rect x="546" y="442" width="46" height="22" rx="11" fill={slate_stroke} opacity="0.16" />
                            <text x="569" y="458" text-anchor="middle" font-family={FONT_MONO} font-size="12" font-weight="700" fill={slate_txt}>
                                "EXT"
                            </text>
                            <text x="272" y="476" font-family={FONT_SANS} font-size="23" font-weight="700" fill={slate_txt}>
                                "External Feeds"
                            </text>
                            <text x="272" y="507" font-family={FONT_MONO} font-size="16" font-weight="500" fill={muted}>
                                "EDGAR · Feeds · RSS"
                            </text>
                        </g>

                        // Node 2: HTML Scrub & Dedup (AMBER — Warm Amber security)
                        <g opacity={n2_op} transform={scale_about(960.0, 481.0, n2_s)}>
                            <rect x="775" y="430" width="370" height="102" rx="14" fill={amber_fill} stroke={amber_stroke} stroke-width="2" />
                            <rect x="1086" y="442" width="46" height="22" rx="11" fill={amber_stroke} opacity="0.18" />
                            <text x="1109" y="458" text-anchor="middle" font-family={FONT_MONO} font-size="12" font-weight="700" fill={amber_txt}>
                                "SEC"
                            </text>
                            <text x="802" y="476" font-family={FONT_SANS} font-size="23" font-weight="700" fill={amber_txt}>
                                "HTML Scrub & Dedup"
                            </text>
                            <text x="802" y="507" font-family={FONT_MONO} font-size="16" font-weight="500" fill={muted}>
                                "Sanitize · Hash · Gate"
                            </text>
                        </g>

                        // Node 3: Zero-Tool Classifier (CYAN — Ocean Cyan backend)
                        <g opacity={n3_op} transform={scale_about(1497.5, 481.0, n3_s)}>
                            <rect x="1315" y="430" width="365" height="102" rx="14" fill={cyan_fill} stroke={cyan_stroke} stroke-width="2" />
                            <rect x="1620" y="442" width="46" height="22" rx="11" fill={cyan_stroke} opacity="0.18" />
                            <text x="1643" y="458" text-anchor="middle" font-family={FONT_MONO} font-size="12" font-weight="700" fill={cyan_txt}>
                                "SVC"
                            </text>
                            <text x="1342" y="476" font-family={FONT_SANS} font-size="23" font-weight="700" fill={cyan_txt}>
                                "Zero-Tool Classifier"
                            </text>
                            <text x="1342" y="507" font-family={FONT_MONO} font-size="16" font-weight="500" fill={muted}>
                                "LLM Triage · Isolated"
                            </text>
                        </g>

                        // Node 4: Real SVG Database Cylinder — WAL desk.sqlite (VIOLET)
                        <g opacity={n4_op} transform={scale_about(425.0, 788.0, n4_s)}>
                            // Cylindrical body + bottom ellipse
                            <path
                                d="M 255 736 L 255 838 A 170 20 0 0 0 595 838 L 595 736 Z"
                                fill={violet_fill}
                                stroke={violet_stroke}
                                stroke-width="2.2"
                            />
                            // Top cylinder cap ellipse
                            <ellipse
                                cx="425"
                                cy="736"
                                rx="170"
                                ry="20"
                                fill={violet_cap}
                                stroke={violet_stroke}
                                stroke-width="2.2"
                            />
                            // Subtle secondary rim highlight
                            <path
                                d="M 255 752 A 170 20 0 0 0 595 752"
                                fill="none"
                                stroke={violet_stroke}
                                stroke-width="1.2"
                                opacity="0.35"
                            />
                            <text x="425" y="796" text-anchor="middle" font-family={FONT_MONO} font-size="21" font-weight="700" fill={violet_txt}>
                                "WAL desk.sqlite"
                            </text>
                            <text x="425" y="825" text-anchor="middle" font-family={FONT_SANS} font-size="16" font-weight="500" fill={muted}>
                                "Append-only · Snapshot"
                            </text>
                        </g>

                        // Node 5: Cockpit SPA (BRAND_BLUE — frontend)
                        <g opacity={n5_op} transform={scale_about(960.0, 788.0, n5_s)}>
                            <rect x="775" y="732" width="370" height="112" rx="14" fill={blue_fill} stroke={blue_stroke} stroke-width="2" />
                            <rect x="1090" y="744" width="42" height="22" rx="11" fill={blue_stroke} opacity="0.18" />
                            <text x="1111" y="760" text-anchor="middle" font-family={FONT_MONO} font-size="12" font-weight="700" fill={blue_txt}>
                                "UI"
                            </text>
                            <text x="802" y="782" font-family={FONT_SANS} font-size="24" font-weight="700" fill={blue_txt}>
                                "Cockpit SPA"
                            </text>
                            <text x="802" y="815" font-family={FONT_MONO} font-size="16" font-weight="500" fill={muted}>
                                "ECharts · Decisions"
                            </text>
                        </g>

                        // Node 6: Ed25519 Signer (AMBER — Warm Amber security)
                        <g opacity={n6_op} transform={scale_about(1497.5, 788.0, n6_s)}>
                            <rect x="1315" y="732" width="365" height="112" rx="14" fill={amber_fill} stroke={amber_stroke} stroke-width="2" />
                            <rect x="1620" y="744" width="46" height="22" rx="11" fill={amber_stroke} opacity="0.18" />
                            <text x="1643" y="760" text-anchor="middle" font-family={FONT_MONO} font-size="12" font-weight="700" fill={amber_txt}>
                                "SEC"
                            </text>
                            <text x="1342" y="782" font-family={FONT_SANS} font-size="24" font-weight="700" fill={amber_txt}>
                                "Ed25519 Signer"
                            </text>
                            <text x="1342" y="815" font-family={FONT_MONO} font-size="16" font-weight="500" fill={muted}>
                                "Verify + Collar"
                            </text>
                        </g>

                    </g>
                </g>
            </g>
        </g>
    )
}
