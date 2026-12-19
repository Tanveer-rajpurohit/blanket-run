import type { LatLon } from "@repo/domain";

export interface Area extends LatLon {
  name: string;
  city: string;
}

/**
 * Localities across Delhi NCR, so anyone can say where they are without GPS.
 * Centre points are approximate (within about a kilometre), which is enough
 * for "within 10 km". Production swaps this for Amazon Location place search.
 */
const rows: [string, string, number, number][] = [
  ["Connaught Place", "Delhi", 28.6315, 77.2167], ["Karol Bagh", "Delhi", 28.6519, 77.1909], ["Paharganj", "Delhi", 28.6448, 77.2167],
  ["Chandni Chowk", "Delhi", 28.6506, 77.2303], ["Daryaganj", "Delhi", 28.6439, 77.241], ["Kashmere Gate", "Delhi", 28.6675, 77.228],
  ["Civil Lines", "Delhi", 28.6814, 77.2226], ["Model Town", "Delhi", 28.7158, 77.191], ["Mukherjee Nagar", "Delhi", 28.7067, 77.212],
  ["Shalimar Bagh", "Delhi", 28.7186, 77.1645], ["Pitampura", "Delhi", 28.7032, 77.132], ["Rohini", "Delhi", 28.7383, 77.0822],
  ["Narela", "Delhi", 28.8526, 77.0929], ["Burari", "Delhi", 28.7536, 77.1966], ["Azadpur", "Delhi", 28.7078, 77.1757],
  ["Ashok Vihar", "Delhi", 28.6951, 77.1817], ["Punjabi Bagh", "Delhi", 28.6683, 77.1316], ["Rajouri Garden", "Delhi", 28.6415, 77.1209],
  ["Patel Nagar", "Delhi", 28.6539, 77.1663], ["Kirti Nagar", "Delhi", 28.655, 77.143], ["Tilak Nagar", "Delhi", 28.64, 77.096],
  ["Janakpuri", "Delhi", 28.6219, 77.0878], ["Vikaspuri", "Delhi", 28.638, 77.07], ["Uttam Nagar", "Delhi", 28.6219, 77.0558],
  ["Dwarka", "Delhi", 28.5921, 77.046], ["Najafgarh", "Delhi", 28.609, 76.9798], ["Palam", "Delhi", 28.585, 77.089],
  ["Vasant Kunj", "Delhi", 28.52, 77.158], ["Mahipalpur", "Delhi", 28.544, 77.125], ["Munirka", "Delhi", 28.558, 77.173],
  ["R K Puram", "Delhi", 28.566, 77.176], ["Hauz Khas", "Delhi", 28.5494, 77.2001], ["Green Park", "Delhi", 28.559, 77.207],
  ["Malviya Nagar", "Delhi", 28.5355, 77.21], ["Saket", "Delhi", 28.5245, 77.2066], ["Mehrauli", "Delhi", 28.519, 77.179],
  ["Chhatarpur", "Delhi", 28.499, 77.175], ["Lajpat Nagar", "Delhi", 28.5677, 77.2433], ["Defence Colony", "Delhi", 28.574, 77.231],
  ["Jangpura", "Delhi", 28.583, 77.241], ["Nizamuddin", "Delhi", 28.589, 77.251], ["Sarai Kale Khan", "Delhi", 28.588, 77.257],
  ["Kalkaji", "Delhi", 28.54, 77.259], ["Nehru Place", "Delhi", 28.549, 77.253], ["Greater Kailash", "Delhi", 28.548, 77.238],
  ["Govindpuri", "Delhi", 28.534, 77.266], ["Okhla", "Delhi", 28.53, 77.271], ["Jamia Nagar", "Delhi", 28.561, 77.283],
  ["Sarita Vihar", "Delhi", 28.53, 77.29], ["Badarpur", "Delhi", 28.493, 77.303], ["Sangam Vihar", "Delhi", 28.505, 77.244],
  ["ITO", "Delhi", 28.628, 77.241], ["Mayur Vihar", "Delhi", 28.604, 77.295], ["Laxmi Nagar", "Delhi", 28.631, 77.277],
  ["Preet Vihar", "Delhi", 28.641, 77.295], ["Anand Vihar", "Delhi", 28.647, 77.316], ["Shahdara", "Delhi", 28.673, 77.289],
  ["Yamuna Pushta", "Delhi", 28.6685, 77.251], ["Seelampur", "Delhi", 28.666, 77.268], ["Dilshad Garden", "Delhi", 28.683, 77.318],
  ["Sector 15", "Noida", 28.585, 77.311], ["Sector 18", "Noida", 28.5708, 77.3261], ["Sector 50", "Noida", 28.57, 77.364],
  ["Sector 62", "Noida", 28.627, 77.365], ["Sector 137", "Noida", 28.51, 77.406], ["Greater Noida West", "Noida", 28.607, 77.433],
  ["Greater Noida", "Greater Noida", 28.4744, 77.504],
  ["Indirapuram", "Ghaziabad", 28.6415, 77.3712], ["Vaishali", "Ghaziabad", 28.645, 77.34], ["Kaushambi", "Ghaziabad", 28.645, 77.323],
  ["Raj Nagar Extension", "Ghaziabad", 28.69, 77.43], ["Ghaziabad city", "Ghaziabad", 28.6692, 77.4538],
  ["Cyber City", "Gurugram", 28.495, 77.089], ["DLF Phase 3", "Gurugram", 28.493, 77.094], ["Sector 29", "Gurugram", 28.469, 77.064],
  ["Golf Course Road", "Gurugram", 28.456, 77.1], ["Sohna Road", "Gurugram", 28.42, 77.043], ["Old Gurugram", "Gurugram", 28.46, 77.03],
  ["Manesar", "Gurugram", 28.354, 76.94],
  ["Faridabad city", "Faridabad", 28.4089, 77.3178], ["NIT Faridabad", "Faridabad", 28.39, 77.3], ["Ballabgarh", "Faridabad", 28.341, 77.327],
];

export const AREAS: Area[] = rows.map(([name, city, lat, lon]) => ({ name, city, lat, lon }));

/** Areas matching what was typed: name starts first, then contains, then city matches. */
export function searchAreas(q: string, limit = 8): Area[] {
  const t = q.trim().toLowerCase();
  if (!t) return AREAS.filter((a) => ["Connaught Place", "Lajpat Nagar", "Rohini", "Dwarka", "Sector 18", "Cyber City"].includes(a.name)).slice(0, limit);
  const score = (a: Area) => {
    const n = a.name.toLowerCase();
    return n.startsWith(t) ? 0 : n.includes(t) ? 1 : a.city.toLowerCase().startsWith(t) ? 2 : 9;
  };
  return AREAS.map((a) => [a, score(a)] as const).filter(([, s]) => s < 9).sort((x, y) => x[1] - y[1]).slice(0, limit).map(([a]) => a);
}
