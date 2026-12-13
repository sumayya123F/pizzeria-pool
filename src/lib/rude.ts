// Rude words, starred out wherever players' own words are shown to other players (chat, reviews).

const RUDE = /\b(f+u+c+k+\w*|sh+i+t+\w*|b+i+t+c+h+\w*|a+s+s+h+o+l+e+\w*|d+i+c+k+\w*|c+u+n+t+\w*|bastard\w*|wh+o+r+e+\w*|sl+u+t+\w*)\b/gi;

/** The text with rude words starred out ("f***"). */
export const starRude = (s: string) => s.replace(RUDE, (w) => w[0] + '*'.repeat(Math.max(2, w.length - 1)));
