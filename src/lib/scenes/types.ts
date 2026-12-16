/** A scene drawn for the hero: its markup, without the <svg> around it. */
export type SceneDrawing = {
  width: number;
  height: number;
  body: string;
  /** The part kept on a narrow screen, where the scene scrolls sideways. */
  crop: { x: number; y: number; width: number; height: number };
};
