import { recipe, type Ask } from "./recipes";
import { sculpt } from "./sculpt";

self.onmessage = ({ data }: MessageEvent<{ key: string; ask: Ask; sharp: number }>) => {
  const pixels = sculpt(recipe(data.ask), data.sharp);
  self.postMessage({ key: data.key, ask: data.ask, pixels }, { transfer: [pixels.data.buffer] });
};
