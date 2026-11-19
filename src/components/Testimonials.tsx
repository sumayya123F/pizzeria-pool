import { Star } from './art';

// Sample reviews from fictional customers. Replace with real ones before launch.
const QUOTES = [
  { stars: 5, text: 'I dragged on way too much bacon and nobody judged me. It showed up hot and looked exactly like what I built.', initials: 'RP', color: '#C42F20', name: 'Rosa Pepperstein', role: 'Bacon enthusiast' },
  { stars: 5, text: 'My kids fought over the Surprise Me button, then fought over the pizza. Ten out of ten, would referee again.', initials: 'MC', color: '#23753A', name: 'Milo Crustwell', role: 'Parent of two tiny chefs' },
  { stars: 4, text: 'Got the Garden Hero badge on my very first pizza. The veggies were ridiculously fresh. Docking one star for the wait.', initials: 'JB', color: '#8B5A2B', name: 'Juniper Basilton', role: 'Garden Hero, level 1' },
];

export function Testimonials() {
  return (
    <section className="sec" aria-labelledby="t-h" style={{ paddingTop: 24 }}>
      <div className="wrap">
        <p className="eyebrow">Happy eaters</p>
        <h2 id="t-h" className="sec-h">What people are saying</h2>
        <div className="quotes">
          {QUOTES.map((q) => (
            <figure className="quote" key={q.name}>
              <div className="stars" role="img" aria-label={`${q.stars} out of 5 stars`}>
                {Array.from({ length: q.stars }, (_, i) => <Star key={i} />)}
              </div>
              <blockquote>{q.text}</blockquote>
              <figcaption className="who">
                <span className="av" style={{ background: q.color }} aria-hidden="true">{q.initials}</span>
                <span><strong>{q.name}</strong><br /><span className="muted" style={{ fontSize: 14 }}>{q.role}</span></span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
