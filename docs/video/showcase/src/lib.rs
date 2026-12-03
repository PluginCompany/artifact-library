//! Artifact Library v0.18.1 — Studio Showcase Video (44s, 1920x1080 @ 60 fps, Skia Vulkan GPU).

pub mod scenes_part1;
pub mod scenes_part2;
pub mod theme;

use fframes::{
    AudioMap, AudioTimestamp::*, AudioTrack, Color, Duration, FFramesContext, Frame, Scene, Scenes,
    Svgr, Video, include_media_dir,
};

use scenes_part1::{DiagramScene, HookScene, PublishScene};
use scenes_part2::{ChartsStylesScene, FeedbackLoopScene, FinaleScene, QualityShareScene};
pub use theme::{HEIGHT, WIDTH};

include_media_dir!(pub struct ArtifactShowcaseMedia, "media");

pub const TOTAL_SECONDS: f32 = 44.0;

pub struct ArtifactShowcaseVideo<'a> {
    pub media: &'a ArtifactShowcaseMedia,
    hook: HookScene,
    publish: PublishScene,
    diagram: DiagramScene,
    charts: ChartsStylesScene,
    feedback: FeedbackLoopScene,
    quality: QualityShareScene,
    finale: FinaleScene,
}

impl<'a> ArtifactShowcaseVideo<'a> {
    pub fn new(media: &'a ArtifactShowcaseMedia, _title: &'a str) -> Self {
        Self {
            media,
            hook: HookScene,
            publish: PublishScene,
            diagram: DiagramScene,
            charts: ChartsStylesScene,
            feedback: FeedbackLoopScene,
            quality: QualityShareScene,
            finale: FinaleScene,
        }
    }
}

impl std::fmt::Debug for ArtifactShowcaseVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ArtifactShowcaseVideo").finish()
    }
}

impl Video for ArtifactShowcaseVideo<'_> {
    const FPS: usize = 60;
    const WIDTH: usize = WIDTH;
    const HEIGHT: usize = HEIGHT;
    const BACKGROUND_COLOR: Color = Color::hex("#0B0F17");

    fn duration(&self) -> Duration<'_> {
        Duration::Auto
    }

    fn audio(&self) -> AudioMap<'_> {
        // Beat-locked 120 BPM soundtrack + frame-exact UI SFX aligned to visual events.
        // Scene global start times (with Overlap::Previous(0.4) transitions):
        //   Hook:      0.0s ..  6.0s
        //   Publish:   6.0s .. 12.0s  (overlap starts 5.6s)
        //   Diagram:  12.0s .. 19.0s  (overlap starts 11.6s; dark wipe at +4.2s => 15.8s)
        //   Charts:   19.0s .. 25.0s  (overlap starts 18.6s)
        //   Feedback: 25.0s .. 33.0s  (overlap starts 24.6s; option click +2.6s => 27.2s; done +4.2s => 28.8s)
        //   Quality:  33.0s .. 38.5s  (overlap starts 32.6s)
        //   Finale:   38.5s .. 44.0s  (overlap starts 38.1s)
        AudioMap::from([
            AudioTrack::new("soundtrack.wav", Second(0.0)..Eof)
                .gain_db(-1.5)
                .fade_in(0.05)
                .fade_out(0.25),
            // Hook: sheets fold into brand icon
            AudioTrack::new("whoosh.wav", Second(1.15)..Eof).gain_db(-10.0),
            AudioTrack::new("pop.wav", Second(1.90)..Eof).gain_db(-9.0),
            // Cut -> Publish + catalog spring open
            AudioTrack::new("whoosh.wav", Second(5.75)..Eof).gain_db(-11.0),
            AudioTrack::new("pop.wav", Second(8.45)..Eof).gain_db(-9.5),
            // Cut -> Diagrams + Light->Dark diagonal wipe
            AudioTrack::new("whoosh.wav", Second(11.75)..Eof).gain_db(-11.0),
            AudioTrack::new("pop.wav", Second(13.00)..Eof).gain_db(-10.0),
            AudioTrack::new("whoosh.wav", Second(15.75)..Eof).gain_db(-8.5),
            // Cut -> Charts & Styles + style switches
            AudioTrack::new("whoosh.wav", Second(18.75)..Eof).gain_db(-11.0),
            AudioTrack::new("click.wav", Second(21.20)..Eof).gain_db(-9.0),
            AudioTrack::new("click.wav", Second(22.60)..Eof).gain_db(-9.0),
            // Cut -> Feedback Loop: cursor clicks Option A, then "I'm done" -> chime!
            AudioTrack::new("whoosh.wav", Second(24.75)..Eof).gain_db(-11.0),
            AudioTrack::new("click.wav", Second(27.20)..Eof).gain_db(-6.5),
            AudioTrack::new("click.wav", Second(28.80)..Eof).gain_db(-6.5),
            AudioTrack::new("chime.wav", Second(29.05)..Eof).gain_db(-5.5),
            // Cut -> Lint & Share
            AudioTrack::new("whoosh.wav", Second(32.75)..Eof).gain_db(-11.0),
            AudioTrack::new("pop.wav", Second(35.00)..Eof).gain_db(-9.5),
            // Cut -> Finale logo lockup
            AudioTrack::new("whoosh.wav", Second(38.25)..Eof).gain_db(-10.0),
            AudioTrack::new("chime.wav", Second(38.80)..Eof).gain_db(-7.5),
        ])
    }

    fn define_scenes(&self) -> Scenes<'_> {
        Scenes::from(vec![
            &self.hook as &dyn Scene,
            &self.publish,
            &self.diagram,
            &self.charts,
            &self.feedback,
            &self.quality,
            &self.finale,
        ])
    }

    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let progress_w = ((frame.seconds() / TOTAL_SECONDS).clamp(0.0, 1.0) * 1920.0).max(0.5);
        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
                <rect width="1920" height="1080" fill="#0B0F17" />
                {ctx.render_scenes(&frame)}
                // Ultra-thin continuous timeline hairline at the bottom edge
                <rect x="0" y="1075" width="1920" height="5" fill="#1E293B" opacity="0.35" />
                <rect x="0" y="1075" width={progress_w} height="5" fill="#286AFA" />
            </svg>
        )
    }
}
