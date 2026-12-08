/**
 * Curated Indian Destination Guide Helper
 * ---------------------------------------
 * Lightweight, zero-API-key city highlights (must-visit spots, famous local
 * food, and quick travel tips) with a general travel checklist fallback for
 * custom stop names.
 */

const CITY_GUIDES = {
  delhi: {
    city: 'Delhi',
    mustVisit: [
      'Humayun’s Tomb',
      'Red Fort & Jama Masjid',
      'India Gate & Kartavya Path',
      'Qutub Minar',
    ],
    localFood: [
      'Paranthe Wali Gali Paranthas',
      'Old Delhi Chole Bhature',
      'Aloo Chaat & Dahi Bhalla',
      'Butter Chicken (Moti Mahal)',
    ],
    travelTip:
      'Use the Delhi Metro (Airport Express / Yellow Line) to reach New Delhi Railway Station traffic-free.',
  },
  'new delhi': null, // Aliased below
  jaipur: {
    city: 'Jaipur',
    mustVisit: [
      'Amber Fort',
      'Hawa Mahal',
      'City Palace & Jantar Mantar',
      'Nahargarh Fort Sunset Point',
    ],
    localFood: [
      'Pyaaz Kachori (Rawat Mishtan)',
      'Dal Baati Churma',
      'Kulhad Lassi (MI Road)',
      'Mawa Ghewar',
    ],
    travelTip:
      'Reach Amber Fort before 9:00 AM for cooler weather, shorter ticket queues, and soft morning photos.',
  },
  ajmer: {
    city: 'Ajmer',
    mustVisit: [
      'Ajmer Sharif Dargah',
      'Ana Sagar Lake Promenade',
      'Adhai Din Ka Jhonpra',
      'Nareli Jain Temple',
    ],
    localFood: [
      'Sohan Halwa',
      'Kadhi Kachori',
      'Malpua & Rabri',
      'Ajmeri Kalakand',
    ],
    travelTip:
      'Keep footwear bags handy and dress modestly near Ajmer Sharif; autos work best for the narrow Dargah lanes.',
  },
  pushkar: {
    city: 'Pushkar',
    mustVisit: [
      'Pushkar Lake & 52 Ghats',
      'Brahma Temple',
      'Savitri Mata Temple Ropeway',
      'Pushkar Camel Fair Grounds',
    ],
    localFood: [
      'Pushkar Malpua & Rabri',
      'Dal Baati Thali',
      'Falafel & Laffa Wraps',
      'Rose Gulkand Lassi',
    ],
    travelTip:
      'Rent scooters after checking fuel levels and sunset timings for Savitri Hill; stick to vegetarian cafes around the holy lake.',
  },
  udaipur: {
    city: 'Udaipur',
    mustVisit: [
      'City Palace Complex',
      'Lake Pichola Sunset Boat Ride',
      'Jagdish Temple & Bagore Ki Haveli',
      'Sajjangarh (Monsoon Palace)',
    ],
    localFood: [
      'Mirchi Bada & Dal Kachori',
      'Mewari Dal Baati Churma',
      'Kesar Jalebi',
      'Rooftop Lakeview Thali',
    ],
    travelTip:
      'Book Lake Pichola boat tickets 30 minutes before sunset and explore Old City lanes on foot or auto.',
  },
  manali: {
    city: 'Manali',
    mustVisit: [
      'Solang Valley',
      'Hadimba Devi Temple',
      'Atal Tunnel & Sissu',
      'Old Manali Cafes',
    ],
    localFood: [
      'Himachali Siddu with Ghee',
      'Fresh River Trout',
      'Hot Thukpa & Momos',
      'Apple Cider & Walnut Pie',
    ],
    travelTip:
      'Leave early (around 6:30 AM) for Solang/Atal Tunnel to avoid Rohtang-highway bottlenecks and afternoon clouds.',
  },
  goa: {
    city: 'Goa',
    mustVisit: [
      'Fort Aguada & Chapora Fort',
      'Baga / Palolem Beaches',
      'Fontainhas Latin Quarter',
      'Basilica of Bom Jesus',
    ],
    localFood: [
      'Goan Fish Curry & Rice',
      'Pork Vindaloo / Xacuti',
      'Poi Bread & Ros Omelette',
      'Bebinca Dessert',
    ],
    travelTip:
      'Rent two-wheelers for coastal beach hopping and carry cash for shack parking and local ferries.',
  },
  panaji: null, // Aliased below
  rishikesh: {
    city: 'Rishikesh',
    mustVisit: [
      'Laxman Jhula & Ram Jhula',
      'Triveni Ghat Ganga Aarti',
      'Beatles Ashram (Chaurasi Kutia)',
      'Neer Garh Waterfall',
    ],
    localFood: [
      'Aloo Puri at Chotiwala',
      'Masala Chai by the Ghats',
      'Ayurvedic Herbal Bowls',
      'Hot Jalebi & Samosa',
    ],
    travelTip:
      'Reach Triveni Ghat by 5:30 PM for evening Ganga Aarti and book river-rafting slots in the morning.',
  },
  varanasi: {
    city: 'Varanasi',
    mustVisit: [
      'Dashashwamedh Ghat Evening Aarti',
      'Sunrise Boat Ride on the Ganga',
      'Kashi Vishwanath Corridor',
      'Sarnath Stupa',
    ],
    localFood: [
      'Kachori Sabzi & Jalebi',
      'Banarasi Tamatar Chaat',
      'Malaiyyo (winter mornings)',
      'Blue Lassi & Banarasi Paan',
    ],
    travelTip:
      'Take a sunrise rowboat from Assi Ghat toward Manikarnika and walk the narrow old-town galis with offline maps.',
  },
  mumbai: {
    city: 'Mumbai',
    mustVisit: [
      'Gateway of India & Colaba',
      'Marine Drive Sunset Promenade',
      'Elephanta Caves Ferry',
      'Bandra Bandstand & Kala Ghoda',
    ],
    localFood: [
      'Vada Pav (Ashok / Aram)',
      'Pav Bhaji at Juhu/Sardar',
      'Irani Chai & Bun Maska',
      'Bombay Sandwich & Sev Puri',
    ],
    travelTip:
      'Use the Western/Harbour local trains or Metro during peak hours to bypass South Mumbai road traffic.',
  },
  bengaluru: {
    city: 'Bengaluru',
    mustVisit: [
      'Cubbon Park & Vidhana Soudha',
      'Lalbagh Botanical Garden',
      'Church Street & MG Road',
      'Bangalore Palace',
    ],
    localFood: [
      'Masala Dosa (MTR / Vidyarthi Bhavan)',
      'Filter Kaapi & Idli Vada',
      'Bisi Bele Bath',
      'Malleshwaram Mangalore Buns',
    ],
    travelTip:
      'Use Namma Metro for Indiranagar, MG Road, and Majestic connections instead of peak-hour cabs.',
  },
  bangalore: null, // Aliased below
  jodhpur: {
    city: 'Jodhpur',
    mustVisit: [
      'Mehrangarh Fort',
      'Jaswant Thada',
      'Clock Tower & Blue City Lanes',
      'Umaid Bhawan Palace',
    ],
    localFood: [
      'Shahi Samosa & Mirchi Bada',
      'Makhaniya Lassi',
      'Pyaaz Kachori (Janta)',
      'Mawa Kachori',
    ],
    travelTip:
      'Take the Mehrangarh audio guide and walk down into the Blue City alleys before sunset.',
  },
  jaisalmer: {
    city: 'Jaisalmer',
    mustVisit: [
      'Jaisalmer Living Fort (Sonar Quila)',
      'Patwon Ki Haveli',
      'Sam / Khuri Sand Dunes',
      'Gadisar Lake',
    ],
    localFood: [
      'Ker Sangri & Bajra Roti',
      'Ghotua Ladoo',
      'Dal Pakwan',
      'Bhang / Spiced Makhania Lassi',
    ],
    travelTip:
      'Stay overnight at a desert camp away from the crowded highway dunes for clear stargazing.',
  },
  agra: {
    city: 'Agra',
    mustVisit: [
      'Taj Mahal (Sunrise Entry)',
      'Agra Fort',
      'Mehtab Bagh Sunset View',
      'Fatehpur Sikri',
    ],
    localFood: [
      'Bedai & Jalebi Breakfast',
      'Agra Petha (Panchi)',
      'Mughlai Paratha',
      'Dalmoth Namkeen',
    ],
    travelTip:
      'Book Taj Mahal East Gate tickets online in advance (closed on Fridays) and enter at 6:00 AM sharp.',
  },
};

CITY_GUIDES['new delhi'] = CITY_GUIDES.delhi;
CITY_GUIDES.panaji = CITY_GUIDES.goa;
CITY_GUIDES.bangalore = CITY_GUIDES.bengaluru;

/**
 * Resolve curated guide for a stop name, or return a helpful general checklist
 * fallback for custom stop names.
 *
 * @param {string} [stopName=''] - Stop or city name.
 * @returns {{ city: string, mustVisit: string[], localFood: string[], travelTip: string, isGeneralFallback: boolean }} Curated guide or fallback checklist.
 */
export function getCityGuide(stopName = '') {
  const raw = String(stopName || '').trim();
  const normalized = raw.toLowerCase().replace(/\s+/g, ' ');
  const primary = normalized.split(',')[0].trim();

  const match = CITY_GUIDES[normalized] || CITY_GUIDES[primary];
  if (match) {
    return {
      ...match,
      isGeneralFallback: false,
    };
  }

  const displayName = raw || 'This Stop';
  return {
    city: displayName,
    mustVisit: [
      `${displayName} Old Town / Main Market`,
      'Top sunrise or sunset viewpoint',
      'Local heritage landmark or museum',
    ],
    localFood: [
      'Regional breakfast specialty',
      'Popular evening street-food lane',
      'Local tea / coffee stop',
    ],
    travelTip:
      'Download offline maps, confirm local last-mile transport rates up front, and keep digital copies of stay/ticket bookings.',
    isGeneralFallback: true,
  };
}
