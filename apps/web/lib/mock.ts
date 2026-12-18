import type { BoardSummary, CollectionPoint, Need } from "@repo/domain";

const inHours = (h: number) => new Date(Date.now() + h * 36e5).toISOString();

export const mockPoints: CollectionPoint[] = [
  {
    id: "p1",
    name: "Hauz Khas Donation Hub",
    area: "Hauz Khas, Delhi",
    lat: 28.5494,
    lon: 77.2001,
    stock: [
      { kind: "blanket", size: "adult", qty: 40, reserved: 0 },
      { kind: "jacket", size: "kids", qty: 12, reserved: 0 },
    ],
  },
  {
    id: "p2",
    name: "Lajpat Nagar Community Hall",
    area: "Lajpat Nagar, Delhi",
    lat: 28.5677,
    lon: 77.2433,
    stock: [{ kind: "blanket", size: "adult", qty: 20, reserved: 5 }],
  },
];

export const mockNeeds: Need[] = [
  {
    id: "n1",
    shelter: {
      id: "s1",
      name: "Seva Night Shelter",
      area: "Sarai Kale Khan",
      lat: 28.5876,
      lon: 77.2587,
    },
    kind: "blanket",
    size: "adult",
    total: 20,
    open: 20,
    neededBy: inHours(3),
    status: "OPEN",
    claimed: 0,
    delivered: 0,
    ver: 1,
  },
  {
    id: "n2",
    shelter: {
      id: "s2",
      name: "Asha Kiran Shelter",
      area: "Yamuna Pushta",
      lat: 28.6692,
      lon: 77.2519,
    },
    kind: "jacket",
    size: "kids",
    total: 10,
    open: 6,
    neededBy: inHours(5),
    status: "OPEN",
    claimed: 0,
    delivered: 0,
    ver: 2,
  },
  {
    id: "n3",
    shelter: {
      id: "s3",
      name: "Rain Basera",
      area: "Nizamuddin",
      lat: 28.5883,
      lon: 77.2507,
    },
    kind: "blanket",
    size: "adult",
    total: 15,
    open: 15,
    neededBy: inHours(8),
    status: "OPEN",
    claimed: 0,
    delivered: 0,
    ver: 1,
  },
];

export const mockSummary: BoardSummary = {
  blanketsWaiting: 65,
  jacketsWaiting: 12,
  sheltersShort: 3,
  delivered: 0,
};
