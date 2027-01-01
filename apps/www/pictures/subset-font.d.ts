declare module 'subset-font' {
  /**
   * Keeps only the letters of a font that a text uses, with the shapes they take when joined.
   *
   * @param font - The font file
   * @param text - The text
   * @param options - The options
   * @param options.targetFormat - The format of the result
   * @returns The smaller font file
   */
  export default function subsetFont(font: Buffer, text: string, options: { targetFormat: 'woff2' }): Promise<Buffer>
}
