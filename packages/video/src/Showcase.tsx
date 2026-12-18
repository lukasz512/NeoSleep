import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { AhuScene } from "./AhuScene";
import { LogoReveal } from "./LogoReveal";
import { PhoneScene } from "./PhoneScene";

const T = 20;
const SCENES = [150, 180, 210, 150];

export const SHOWCASE_FPS = 30;
export const SHOWCASE_DURATION = SCENES.reduce((a, b) => a + b, 0) - T * (SCENES.length - 1);

export const Showcase = () => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={SCENES[0]}>
      <LogoReveal />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence durationInFrames={SCENES[1]}>
      <AhuScene />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={slide({ direction: "from-right" })} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence durationInFrames={SCENES[2]}>
      <PhoneScene />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence durationInFrames={SCENES[3]}>
      <LogoReveal tagline="Better sleep, managed end to end" />
    </TransitionSeries.Sequence>
  </TransitionSeries>
);
