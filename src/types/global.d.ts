declare module '*.vert' {
  const source: string;
  export default source;
}

declare module '*.frag' {
  const source: string;
  export default source;
}

declare module '*.glsl' {
  const source: string;
  export default source;
}

interface Window {
  cv?: OpenCVInstance;
}

interface OpenCVMat {
  rows: number;
  cols: number;
  data: Uint8Array;
  data32F: Float32Array;
  data16S: Int16Array;
  delete(): void;
}

interface OpenCVInstance {
  Mat: new () => OpenCVMat;
  Size: new (width: number, height: number) => unknown;
  COLOR_RGBA2GRAY: number;
  CV_32F: number;
  BORDER_DEFAULT: number;
  imread(canvas: HTMLCanvasElement): OpenCVMat;
  cvtColor(src: OpenCVMat, dst: OpenCVMat, code: number): void;
  GaussianBlur(src: OpenCVMat, dst: OpenCVMat, ksize: unknown, sigmaX: number): void;
  Sobel(
    src: OpenCVMat,
    dst: OpenCVMat,
    ddepth: number,
    dx: number,
    dy: number,
    ksize: number,
    scale?: number,
    delta?: number,
    borderType?: number
  ): void;
  Canny(src: OpenCVMat, dst: OpenCVMat, threshold1: number, threshold2: number): void;
  magnitude(x: OpenCVMat, y: OpenCVMat, dst: OpenCVMat): void;
  phase(x: OpenCVMat, y: OpenCVMat, dst: OpenCVMat): void;
  createCLAHE?(clipLimit: number, tileGridSize: unknown): {
    apply(src: OpenCVMat, dst: OpenCVMat): void;
    delete(): void;
  };
}

