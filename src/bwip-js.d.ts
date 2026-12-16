declare module 'bwip-js' {
  export interface RawOptions {
    bcid: string;
    text: string;
    parse?: boolean;
    parsefnc?: boolean;
    [key: string]: unknown;
  }

  export type RawSymbol =
    | { bbs: number[]; bhs: number[]; sbs: number[] }
    | { pixs: number[]; pixx: number; pixy: number; height: number; width: number };

  export function raw(options: RawOptions): RawSymbol[];

  const bwipjs: {
    raw: typeof raw;
  };
  export default bwipjs;
}
