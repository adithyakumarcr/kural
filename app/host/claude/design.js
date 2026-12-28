// An element of the page he worked on in Design (the page's core/marks.js makes the chips), as the AI gets it. What he changed is said
// in Kural's words; everything the page says about itself stays apart as material.
const HOW = `The parts marked "in Design" are places on the app's page that the user pointed at, in the running app. What they changed by hand there was only tried on the page and is saved nowhere: write it into the source code. Do it the way this project does such things: find where the element is defined (the component, the template, the style rule, the class or design token that gives the value now) and change it there, with the project's own classes, variables, spacing steps and units. Never as an inline style, with !important or with a selector made of positions. Values are pixels as seen on the screen; when a class or token of the project has exactly this value, use it. When the same element is drawn several times or the rule is used elsewhere too, change what the user means and say what else it changes. On a picture you see the page with the changes tried; frames, numbers and drawing on it are the user's marks and not part of the page.`;
/** c: a chip {k: "element", t, data: {design, ...}}. t: {one, calm, cut} of prompt.js. */
function chip(c, { one, calm, cut }) {
  const { design: d = {}, ...page } = c.data, css = (v) => one(String(v ?? "")).slice(0, 120), mine = [], l = (v) => (Array.isArray(v) ? v : []);
  for (const s of l(d.set)) if (s.css === "display") { mine.push(s.to === "none" ? "take it away (hide it, or remove it where nothing else needs it)" : "show it"); } else mine.push(`${css(s.css)}: ${css(s.to)}${s.is ? ` (the page's own ${css(s.is)})` : ""}`);
  for (const x of l(d.texts)) mine.push(x.to ? `its words: ${JSON.stringify(calm(cut(String(x.to), 5000)))}` : "its words taken out");
  if (d.order) mine.push(`its place among its neighbours: ${+d.order.to || 1} of ${+d.order.of || 1}`);
  const as = { phone: "a phone", tablet: "a tablet" }[page.as], head = [`- ${d.n ? `part ${+d.n} of the message, ` : ""}in Design: ${d.with ? "this element too" : d.area ? "a part of the page (the frame on the picture)" : d.drawn && !page.selector ? "a drawing on the page" : "this element"}`, d.drawn && page.selector ? ", with a drawing" : "", d.picture ? ", the next picture shows it" : "", as ? `. They looked at it as on ${as}, ${+page.width || 0} pixels wide: change only the layout for that width if the project has one of its own` : ""].join("");
  const added = cut(JSON.stringify({ name: c.t, ...page }), 8000);
  return `${head}.${mine.length ? ` The user changed: ${mine.join("; ")}.` : ""}\n<kural_added name="what the page says about it">\n${calm(added)}\n</kural_added>`;
}
module.exports = { HOW, chip };
