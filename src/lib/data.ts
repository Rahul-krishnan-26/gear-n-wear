export type SeedProduct = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  priceCents: number;
  compareAtCents: number | null;
  category: string;
  collection: string;
  colors: string[];
  sizes: string[];
  images: string[];
  rating: string;
  reviewCount: number;
  badge: string | null;
  featured: boolean;
  stock: number;
};

export type SeedReview = {
  productSlug: string;
  author: string;
  rating: number;
  title: string;
  body: string;
};

const img = (id: number, w = 900, h = 1200) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=${w}&h=${h}`;

export const SEED_PRODUCTS: SeedProduct[] = [
  {
    slug: "main-character-oversized-tee",
    name: "Main Character Energy Tee",
    tagline: "Boxy, heavyweight, unapologetically loud",
    description:
      "Our signature boxy oversized tee cut from 240gsm heavyweight cotton. Dropped shoulders, ribbed collar that actually holds its shape, and a slightly cropped hem so it sits perfectly over baggy jeans or cargos. Pre-washed for that lived-in softness from day one.",
    priceCents: 129900,
    compareAtCents: 179900,
    category: "Oversized",
    collection: "Bestsellers",
    colors: ["Washed Black", "Ecru", "Sage"],
    sizes: ["XS", "S", "M", "L", "XL", "2XL"],
    images: [
      img(19273260),
      img(3399996),
      img(12922554),
      img(8532638),
    ],
    rating: "4.9",
    reviewCount: 2841,
    badge: "Bestseller",
    featured: true,
    stock: 142,
  },
  {
    slug: "offline-mode-graphic-tee",
    name: "Offline Mode Graphic Tee",
    tagline: "For the chronically online",
    description:
      "Puff-print graphic on the front, tiny embroidered wifi-off icon on the sleeve. Garment-dyed for a vintage fade that looks better every wash. This is the tee that gets stopped on the street.",
    priceCents: 149900,
    compareAtCents: null,
    category: "Graphic",
    collection: "New Drops",
    colors: ["Washed Black", "White", "Baby Blue"],
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [
      img(20442642),
      img(12922553),
      img(9558567),
      img(8532611),
    ],
    rating: "4.8",
    reviewCount: 1923,
    badge: "New",
    featured: true,
    stock: 98,
  },
  {
    slug: "no-thoughts-heavyweight-tee",
    name: "No Thoughts Just Vibes Tee",
    tagline: "240gsm heavyweight essential",
    description:
      "The heavyweight tee that started it all. Thick, structured, zero transparency. Perfect boxy drape that works tucked, untucked, or layered under a flannel. If you own one tee, make it this one.",
    priceCents: 159900,
    compareAtCents: null,
    category: "Oversized",
    collection: "Essentials",
    colors: ["Washed Black", "Ecru", "Washed Grey"],
    sizes: ["XS", "S", "M", "L", "XL", "2XL"],
    images: [
      img(3399996),
      img(12922554),
      img(19862949),
      img(8532616),
    ],
    rating: "4.9",
    reviewCount: 3102,
    badge: "Bestseller",
    featured: true,
    stock: 210,
  },
  {
    slug: "soft-launch-baby-tee",
    name: "Soft Launch Baby Tee",
    tagline: "Fitted, cropped, iconic",
    description:
      "Snatched but soft. Our baby tee hits just above the waistband with a slightly scooped neckline. Ribbed stretch cotton that hugs without squeezing. Pairs with everything from low-rise jeans to pleated skirts.",
    priceCents: 99900,
    compareAtCents: 139900,
    category: "Baby Tees",
    collection: "Y2K Revival",
    colors: ["Baby Pink", "White", "Black"],
    sizes: ["XS", "S", "M", "L"],
    images: [
      img(9558584),
      img(8217291),
      img(9558583),
      img(7665789),
    ],
    rating: "4.7",
    reviewCount: 1204,
    badge: "Trending",
    featured: true,
    stock: 76,
  },
  {
    slug: "retrograde-vintage-wash-tee",
    name: "Retrograde Vintage Wash Tee",
    tagline: "Sun-faded like your favorite thrift find",
    description:
      "Garment-dyed and enzyme-washed for that perfect sun-faded vintage look. Each piece is slightly unique — no two fades are exactly alike. Soft, slouchy, and endlessly wearable.",
    priceCents: 139900,
    compareAtCents: null,
    category: "Vintage",
    collection: "Y2K Revival",
    colors: ["Washed Grey", "Washed Black", "Ecru"],
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [
      img(16314579),
      img(5899073),
      img(6785000),
      img(8346218),
    ],
    rating: "4.8",
    reviewCount: 987,
    badge: null,
    featured: false,
    stock: 64,
  },
  {
    slug: "delulu-long-sleeve",
    name: "Delulu Is The Solulu Long Sleeve",
    tagline: "Manifest it in heavyweight jersey",
    description:
      "Long sleeve version of our viral graphic. Ribbed cuffs, extended body length for layering, and that same puff-print front. Manifesting has never looked this good.",
    priceCents: 169900,
    compareAtCents: 219900,
    category: "Long Sleeve",
    collection: "New Drops",
    colors: ["Washed Black", "Ecru", "Sage"],
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [
      img(5899061),
      img(5899076),
      img(5899270),
      img(9558699),
    ],
    rating: "4.9",
    reviewCount: 1567,
    badge: "Viral",
    featured: true,
    stock: 88,
  },
  {
    slug: "it-girl-cropped-tee",
    name: "It Girl Cropped Tee",
    tagline: "Cropped to perfection",
    description:
      "Not too cropped, not too long — just right. Our It Girl tee is cut to hit at the natural waist with a clean raw hem. Wear it solo in summer, layered in winter.",
    priceCents: 109900,
    compareAtCents: null,
    category: "Cropped",
    collection: "Essentials",
    colors: ["White", "Baby Pink", "Black"],
    sizes: ["XS", "S", "M", "L"],
    images: [
      img(8217366),
      img(16180641),
      img(7665788),
      img(9558721),
    ],
    rating: "4.6",
    reviewCount: 743,
    badge: null,
    featured: false,
    stock: 112,
  },
  {
    slug: "butterfly-effect-puff-tee",
    name: "Butterfly Effect Puff Print Tee",
    tagline: "3D puff print, zero effort",
    description:
      "Hand-finished puff print that you can feel. Oversized butterfly graphic with a vintage crackle texture. The print gets softer with every wash while keeping its dimension.",
    priceCents: 159900,
    compareAtCents: null,
    category: "Graphic",
    collection: "New Drops",
    colors: ["Ecru", "Washed Black", "Baby Blue"],
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [
      img(31716926),
      img(19273260),
      img(5325899),
      img(8346226),
    ],
    rating: "4.8",
    reviewCount: 1102,
    badge: "New",
    featured: true,
    stock: 59,
  },
  {
    slug: "acid-wash-dream-tee",
    name: "Acid Wash Dream Tee",
    tagline: "One-of-one acid wash",
    description:
      "Each Acid Wash Dream is hand-treated so no two are identical. Soft mineral wash with a lived-in drape. The ultimate thrift-store fantasy without the hunt.",
    priceCents: 119900,
    compareAtCents: 169900,
    category: "Vintage",
    collection: "Y2K Revival",
    colors: ["Washed Grey", "Washed Black", "Sage"],
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [
      img(5899073),
      img(6785000),
      img(5560410),
      img(8346225),
    ],
    rating: "4.7",
    reviewCount: 891,
    badge: "Limited",
    featured: false,
    stock: 34,
  },
  {
    slug: "y2k-ringer-tee",
    name: "Y2K Ringer Tee",
    tagline: "Contrast trim, pure nostalgia",
    description:
      "The ringer tee is back and better. Contrast binding on collar and sleeves, fitted through the body with a slightly cropped length. Pure early-2000s energy.",
    priceCents: 109900,
    compareAtCents: null,
    category: "Baby Tees",
    collection: "Y2K Revival",
    colors: ["White", "Baby Pink", "Baby Blue"],
    sizes: ["XS", "S", "M", "L"],
    images: [
      img(9558584),
      img(8217291),
      img(9558583),
      img(10132110),
    ],
    rating: "4.7",
    reviewCount: 654,
    badge: null,
    featured: false,
    stock: 93,
  },
  {
    slug: "stay-weird-embroidered-tee",
    name: "Stay Weird Embroidered Tee",
    tagline: "Quiet luxury, loud message",
    description:
      "Minimal embroidery on heavyweight cotton. 'Stay Weird' stitched in tonal thread on the chest. Understated from afar, iconic up close. The tee for introverts with main-character energy.",
    priceCents: 129900,
    compareAtCents: null,
    category: "Oversized",
    collection: "Essentials",
    colors: ["Ecru", "Washed Black", "White"],
    sizes: ["XS", "S", "M", "L", "XL", "2XL"],
    images: [
      img(7665789),
      img(16180641),
      img(20009031),
      img(8532638),
    ],
    rating: "4.9",
    reviewCount: 1789,
    badge: "Bestseller",
    featured: true,
    stock: 167,
  },
  {
    slug: "chronically-online-tee",
    name: "Chronically Online Oversized Tee",
    tagline: "Relatable, wearable, viral",
    description:
      "Our most-shared graphic ever, now on the perfect oversized blank. Back print with the full manifesto, front chest hit. If you know, you know.",
    priceCents: 149900,
    compareAtCents: null,
    category: "Graphic",
    collection: "Bestsellers",
    colors: ["Washed Black", "Ecru", "Washed Grey"],
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [
      img(20442642),
      img(3399996),
      img(12922553),
      img(9558567),
    ],
    rating: "4.8",
    reviewCount: 2210,
    badge: "Bestseller",
    featured: true,
    stock: 134,
  },
];

export const SEED_REVIEWS: SeedReview[] = [
  { productSlug: "main-character-oversized-tee", author: "Ananya R.", rating: 5, title: "The perfect boxy fit", body: "I've washed this like 20 times and it still looks brand new. The heavyweight fabric is no joke — it drapes exactly how I want. Got so many compliments at the Sunday flea at Bandra." },
  { productSlug: "main-character-oversized-tee", author: "Arjun K.", rating: 5, title: "Worth every penny", body: "Finally a tee that doesn't go boxy in a weird way after washing. Size down if you want regular fit, stay true for oversized. The collar hasn't stretched at all." },
  { productSlug: "main-character-oversized-tee", author: "Priya S.", rating: 4, title: "Great, runs slightly big", body: "Love the quality but it is VERY oversized. I'm 5'3\" and the small still hits mid-thigh. That's the vibe though — just know what you're getting into." },
  { productSlug: "offline-mode-graphic-tee", author: "Aditya T.", rating: 5, title: "My most complimented tee", body: "The puff print is insane quality. Got stopped twice in one day asking where it's from. Fits exactly like the photos." },
  { productSlug: "offline-mode-graphic-tee", author: "Sanya L.", rating: 5, title: "Soft and structured", body: "Heavyweight but not hot. Wore it all day in Mumbai humidity and was fine. Print hasn't cracked at all after multiple washes." },
  { productSlug: "no-thoughts-heavyweight-tee", author: "Kabir M.", rating: 5, title: "Bought 3 more after first", body: "This is the tee. I own the black, ecru, and grey now. The weight of the fabric makes it feel like a ₹4,000 tee. Zero transparency even in white." },
  { productSlug: "no-thoughts-heavyweight-tee", author: "Riya D.", rating: 5, title: "Finally, a heavyweight that lasts", body: "Most 'heavyweight' tees are thin. This one is actually thick. Collar still perfect after 2 months of weekly wear." },
  { productSlug: "soft-launch-baby-tee", author: "Zara F.", rating: 5, title: "Snatched but comfy", body: "The stretch is perfect — fitted without being tight. Length is exactly where it should be. Wore it with low rise jeans and it was perfect." },
  { productSlug: "soft-launch-baby-tee", author: "Nisha P.", rating: 4, title: "Cute but size up", body: "Really cute and soft. I'm a 34B and the small was a bit tight in the chest. Exchanged for medium and it's perfect now." },
  { productSlug: "delulu-long-sleeve", author: "Karan W.", rating: 5, title: "Manifesting in style", body: "The long sleeve is perfect for layering. Sleeves are long enough for my tall arms. Print is still perfect after washing." },
  { productSlug: "delulu-long-sleeve", author: "Ishita H.", rating: 5, title: "Viral for a reason", body: "Saw this on Instagram Reels and had to have it. Even better in person. The fabric weight is premium." },
  { productSlug: "butterfly-effect-puff-tee", author: "Lavanya G.", rating: 5, title: "The puff print is unreal", body: "You can actually feel the dimension. Gets softer every wash. My favorite graphic tee right now." },
  { productSlug: "stay-weird-embroidered-tee", author: "Om B.", rating: 5, title: "Quiet but iconic", body: "Love that it's embroidered not printed — feels so much more premium. Goes with literally everything." },
  { productSlug: "chronically-online-tee", author: "Meera C.", rating: 5, title: "So relatable", body: "Bought this as a joke and now it's my most worn tee. The back print is hilarious. Quality is way better than expected." },
  { productSlug: "retrograde-vintage-wash-tee", author: "Farhan O.", rating: 4, title: "Perfect vintage fade", body: "Looks like I thrifted it at Sarojini for ₹200 but feels like a ₹3,000 tee. Each one is slightly different which I love." },
  { productSlug: "acid-wash-dream-tee", author: "Isha L.", rating: 5, title: "One of one", body: "Mine has a unique pattern no one else has. Super soft. Got compliments the first time I wore it out." },
  { productSlug: "y2k-ringer-tee", author: "Hiya J.", rating: 5, title: "Pure nostalgia", body: "The contrast trim is perfect. Fits like a true baby tee. Wore it to a Y2K-themed college fest and it was a hit." },
  { productSlug: "it-girl-cropped-tee", author: "Aarohi N.", rating: 4, title: "Perfect crop length", body: "Not too cropped which is hard to find. Hits right at the waistband. Soft and doesn't ride up." },
];

export const CATEGORIES = ["All", "Oversized", "Graphic", "Baby Tees", "Long Sleeve", "Cropped", "Vintage"];
export const COLLECTIONS = ["All", "New Drops", "Bestsellers", "Y2K Revival", "Essentials"];
export const ALL_COLORS = ["Washed Black", "Ecru", "White", "Washed Grey", "Sage", "Baby Pink", "Baby Blue"];
export const ALL_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];
