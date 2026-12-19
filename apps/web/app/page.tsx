import { existsSync } from "node:fs";
import Landing from "@/components/run/Landing";

// A headline font that is only licensed for trying out can be dropped in public/trial-fonts.
// It shows in development alone: the folder is ignored by git and Docker, and every build uses Newsreader.
const isTrying = process.env.NODE_ENV === "development" && existsSync("public/trial-fonts/story.otf");
const trial = `@font-face{font-family:"Story Trial";src:url("/trial-fonts/story.otf");font-weight:300}:root{--font-trial:"Story Trial"}`;

export default function Home() {
  return (
    <>
      {isTrying && <style>{trial}</style>}
      <Landing />
    </>
  );
}
