import { Composition } from "remotion";
import { Intro, INTRO_DURATION, INTRO_FPS } from "./Intro";

export const Root = () => (
  <Composition
    id="Intro"
    component={Intro}
    durationInFrames={INTRO_DURATION}
    fps={INTRO_FPS}
    width={1920}
    height={1080}
  />
);
