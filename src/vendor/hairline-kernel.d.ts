/** The part of the Hairline kernel that encapsulation.ts uses. */
export type Point = [x: number, y: number];
export type Point3 = [x: number, y: number, z: number];
export type Rect = [x0: number, y0: number, x1: number, y1: number];

export interface Sample {
  u: number;
  v: number;
  nu: number;
  nv: number;
}

export type Project = (x: number, y: number, z: number) => Point;
export type Front = (sample: Sample) => boolean;

export interface Camera {
  az: number;
  k: number;
  S: number;
  ox: number;
  oy: number;
}

export interface Spring {
  x: number;
  v: number;
  t: number;
}

export interface Solid {
  g: SVGGElement;
  sil: SVGPathElement;
  cr: SVGPathElement;
}

export const HL: {
  Cam(azDeg: number, k: number, S: number): Camera;
  fit(C: Camera, points: Point3[], cx: number, cy: number): void;
  proj(C: Camera): Project;
  facing(C: Camera): Front;
  rrect(u0: number, v0: number, u1: number, v1: number, r: number, n?: number): Sample[];
  rings(x0: number, y0: number, x1: number, y1: number, r: number, b: number): [ring: Sample[], inner: Sample[]];
  prism(P: Project, front: Front, ring: Sample[], inner: Sample[], z0: number, z1: number): { sil: string; crease: string };
  ringAt(P: Project, ring: Sample[], z: number): Point[];
  run(ring: Sample[], keep: Front): Sample[];
  hull(points: Point[]): Point[];
  extremes(P: Project, ring: Sample[]): Sample[];
  poly(points: Point[]): string;
  open(points: Point[]): string;
  seg(a: Point, b: Point): string;
  clamp(v: number, a: number, b: number): number;
  spring(x: number): Spring;
  stepS(spring: Spring, dt: number): boolean;
  mk<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element): SVGElementTagNameMap[K];
  solid(parent: Element): Solid;
  put(el: Solid, paths: { sil: string; crease: string }): void;
  flatDot(parent: Element, C: Camera, r: number, cls: string): SVGEllipseElement;
  place(el: Element, point: Point): void;
  register(stage: Element, tick: (dt: number, now: number) => boolean): { wake(): void; unregister(): void };
  pointer(stage: Element, handlers: { move(point: Point, event: PointerEvent): void; leave(): void }): () => void;
  disposer(): { add(fn: () => void): void; dispose(): void };
};
