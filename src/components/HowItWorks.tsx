const STEPS = [
  {
    title: 'Pick your base',
    text: "Size, crust, and sauce. Thin and crispy or stuffed with cheese, it's your call.",
    icon: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5.5" /></>,
  },
  {
    title: 'Drag on toppings',
    text: 'As many as you like. Drop them on the pizza and watch them land.',
    icon: <><path d="M9 11V5a2 2 0 0 1 4 0v5" /><path d="M13 10V8.5a2 2 0 0 1 4 0V12" /><path d="M17 11a2 2 0 0 1 4 0v3a8 8 0 0 1-8 8h-1a7 7 0 0 1-5.6-2.8L3 15.5a2 2 0 0 1 3-2.6L9 15" /></>,
  },
  {
    title: 'Confirm and order',
    text: 'We bake it, you eat it. Fresh out of the wood-fired oven and on its way.',
    icon: <path d="M20 6L9 17l-5-5" />,
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="sec" aria-labelledby="how-h" style={{ paddingTop: 24 }}>
      <div className="wrap">
        <p className="eyebrow">How it works</p>
        <h2 id="how-h" className="sec-h">Three steps to pizza bliss</h2>
        <div className="steps">
          {STEPS.map((st, i) => (
            <article className="step" key={st.title}>
              <div className="step-ic">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{st.icon}</svg>
              </div>
              <p className="step-n">Step {i + 1}</p>
              <h3>{st.title}</h3>
              <p>{st.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
