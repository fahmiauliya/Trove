// The title and the one paragraph under the header (Figma 559:21214):
// both 14px, the title medium, 12px apart, 560px wide, on the grid's left edge.
export default function Intro() {
  return (
    <section className="intro container--wide">
      <p className="intro__title">Design references, sorted clearly</p>
      <p>
        A free collection of websites, components, open-source projects and visual resources for designers and
        builders. Hand-picked and kept simple.
      </p>
    </section>
  );
}
