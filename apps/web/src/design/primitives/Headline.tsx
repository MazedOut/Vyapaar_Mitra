// OWNER: Tirth. Translators can place the emphasis anywhere in the sentence.
export function Headline({ text }: { text: string }) {
  const [before, word, after] = text.split(/\{\{(.+?)\}\}/);
  return <h1 className="hero-line ds-display">
    {before}{word && <mark>{word}</mark>}{after}
    <svg viewBox="0 0 44 44" fill="currentColor" aria-hidden="true">
      <path d="M17 5Q18 21 32 22Q18 24 17 40Q15 24 2 22Q15 21 17 5M35 0Q36 9 44 9Q36 10 35 18Q34 10 26 9Q34 9 35 0"/>
    </svg>
  </h1>;
}
