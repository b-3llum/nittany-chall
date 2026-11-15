import React from "react";
import { Composition, continueRender, delayRender, staticFile } from "remotion";
import { Promo, TOTAL } from "./Promo";
import { Vertical } from "./Vertical";

// Load the app's brand font before any frame renders.
const wait = delayRender("Loading Inter Tight");
const face = new FontFace("Inter Tight", `url(${staticFile("fonts/InterTight-Variable-latin.woff2")}) format("woff2")`, { weight: "100 900" });
face
  .load()
  .then((f) => {
    document.fonts.add(f);
    continueRender(wait);
  })
  .catch(() => continueRender(wait));

export function Root() {
  return (
    <>
      <Composition id="Promo" component={Promo} durationInFrames={TOTAL} fps={30} width={1920} height={1080} />
      <Composition id="PromoVertical" component={Vertical} durationInFrames={TOTAL} fps={30} width={1080} height={1920} />
    </>
  );
}
