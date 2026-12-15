// Seagull Cabs' prices: what a ride costs, and what a cab driver earns for a fare. Pure logic, no DOM.

/** A fare: a base charge, then so much a metre (the town's 10 units are a metre). Rounded to 50c. */
export const fareFor = (length: number) => Math.round((2 + length / 700) * 2) / 2;
/** What you earn driving a fare: most of the fare, and a tip for a good drive (0 to 3 stars). Rounded to 50c. */
export const driverPay = (fare: number, stars: number) => Math.round((fare * 0.8 + [0, 0.5, 1, 2][Math.max(0, Math.min(3, Math.round(stars)))]) * 2) / 2;
