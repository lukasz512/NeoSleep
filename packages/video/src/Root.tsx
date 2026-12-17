import { Composition } from "remotion";
import { Intro, INTRO_DURATION, INTRO_FPS } from "./Intro";
import { LogoReveal } from "./LogoReveal";
import { Showcase, SHOWCASE_DURATION, SHOWCASE_FPS } from "./Showcase";

export const Root = () => (
  <>
    <Composition id="Intro" component={Intro} durationInFrames={INTRO_DURATION} fps={INTRO_FPS} width={1920} height={1080} />
    <Composition id="Showcase" component={Showcase} durationInFrames={SHOWCASE_DURATION} fps={SHOWCASE_FPS} width={1920} height={1080} />
    {/* Vertical logo sting for stories and reels */}
    <Composition
      id="LogoReveal"
      component={LogoReveal}
      durationInFrames={150}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ tagline: "Better sleep" }}
    />
  </>
);
