/**
 * Every branch a school lists on its own site or brochure, with a map pin
 * (owner, 2026-11-29), for the map and branch list on its page under
 * `/driving-schools-kenya/<slug>`. Keyed by that page's slug.
 *
 * Read on 2026-11-29 from each `source`. Pins come from OpenStreetMap or
 * from the school's own Plus Codes, as `pins` says for each school: they mark
 * the building, street or area a branch names, not its door. AA is left out:
 * AA Kenya lists its offices without saying which teach driving.
 *
 * The seed gives the board's sponsor schools these same branches
 * (`seed/src/data/school-profiles.ts`), so the local demo matches the site.
 */
export type ListedBranch = {
  name: string;
  town: string;
  /** As the school gives it. */
  address: string;
  pin: { lat: number; lng: number };
};

export type BranchList = {
  source: { label: string; url: string };
  /** How the pins were placed, finishing "Pins follow ...". */
  pins: string;
  /** What the school says beyond its list, e.g. that it has more branches. */
  note?: string;
  branches: ListedBranch[];
};

/** When the branch lists were read. */
export const BRANCHES_CHECKED = "2026-11-29";

const src = (label: string, url: string) => ({ label, url });

export const LISTED_BRANCHES: Readonly<Record<string, BranchList>> = {
  "heltz-driving-academy": {
    source: src(
      "Heltz branches page",
      "https://heltzdrivingschool.com/branches/",
    ),
    pins: "its branch addresses: the building or street where OpenStreetMap has it, else the area",
    branches: [
      {
        name: "Tom Mboya (head office)",
        town: "Nairobi",
        address: "1st Floor, Sheikh House, Tom Mboya Street, Nairobi CBD",
        pin: { lat: -1.2831, lng: 36.8243 },
      },
      {
        name: "Harambee Avenue",
        town: "Nairobi",
        address:
          "3rd Floor, Jeevan Bharati House, Harambee Avenue, opposite Electricity House",
        pin: { lat: -1.2885, lng: 36.8254 },
      },
      {
        name: "Westlands",
        town: "Nairobi",
        address: "2nd Floor, Westlands Arcade, Chiromo Road, next to Naivas",
        pin: { lat: -1.2649, lng: 36.803 },
      },
      {
        name: "Parklands",
        town: "Nairobi",
        address: "Shams Residence, Kusi Lane, off Third Parklands Avenue",
        pin: { lat: -1.2572, lng: 36.8155 },
      },
      {
        name: "Industrial Area",
        town: "Nairobi",
        address:
          "Ground Floor, Enterprise Road, opposite Homa Bay Road, next to Shell",
        pin: { lat: -1.3212, lng: 36.8681 },
      },
      {
        name: "Donholm",
        town: "Nairobi",
        address:
          "1st Floor, near the roundabout, off Outer Ring Road, next to Naivas",
        pin: { lat: -1.2992, lng: 36.8887 },
      },
      {
        name: "Embakasi",
        town: "Nairobi",
        address:
          "Ground Floor, Outer Ring Road, Pipeline, next to Bata and Aga Khan Hospital",
        pin: { lat: -1.3201, lng: 36.8936 },
      },
      {
        name: "Umoja",
        town: "Nairobi",
        address:
          "Ground Floor, Maliwa Plaza, Moi Drive, next to Peacock Stage C",
        pin: { lat: -1.2843, lng: 36.8971 },
      },
      {
        name: "Ruaraka",
        town: "Nairobi",
        address:
          "Ground Floor, Drive-in Estate, near GSU Roundabout, Outer Ring Road, opposite Shell",
        pin: { lat: -1.243, lng: 36.8756 },
      },
      {
        name: "Ngara",
        town: "Nairobi",
        address:
          "Bano House, past Post Bank, near the Ngara and Thika Road junction",
        pin: { lat: -1.2735, lng: 36.8286 },
      },
      {
        name: "Utawala",
        town: "Nairobi",
        address:
          "1st Floor, next to Easymart Supermarket, opposite Family Bank, next to Shell",
        pin: { lat: -1.2844, lng: 36.9681 },
      },
      {
        name: "South C",
        town: "Nairobi",
        address:
          "1st Floor, minimall, South C Shopping Centre, Muhoho Avenue, opposite First Community Bank",
        pin: { lat: -1.3141, lng: 36.8278 },
      },
      {
        name: "South B",
        town: "Nairobi",
        address: "1st Floor, Likoni Mall, Likoni Road, opposite Winners Chapel",
        pin: { lat: -1.3142, lng: 36.8377 },
      },
    ],
  },
  "top-gear-driving-school": {
    source: src(
      "Top Gear branches page",
      "https://topgeardrivingschool.co.ke/our-branches/",
    ),
    pins: "the Plus Code it gives each branch; the area where a code is missing or repeated",
    branches: [
      {
        name: "Kawangware",
        town: "Nairobi",
        address: "Kawangware, Nairobi",
        pin: { lat: -1.2902, lng: 36.7456 },
      },
      {
        name: "Zimmerman",
        town: "Nairobi",
        address: "Zimmerman, Nairobi",
        pin: { lat: -1.2123, lng: 36.8934 },
      },
      {
        name: "Utawala",
        town: "Nairobi",
        address: "Utawala, Nairobi",
        pin: { lat: -1.2803, lng: 36.9642 },
      },
      {
        name: "Pipeline",
        town: "Nairobi",
        address: "Pipeline, Nairobi",
        pin: { lat: -1.3171, lng: 36.896 },
      },
      {
        name: "Umoja",
        town: "Nairobi",
        address: "Umoja, Nairobi",
        pin: { lat: -1.2843, lng: 36.8866 },
      },
      {
        name: "Bee Centre",
        town: "Nairobi",
        address: "Bee Centre",
        pin: { lat: -1.2827, lng: 36.9025 },
      },
      {
        name: "Kayole Junction",
        town: "Nairobi",
        address: "Kayole Junction, Nairobi",
        pin: { lat: -1.2667, lng: 36.9194 },
      },
      {
        name: "Mururui",
        town: "Nairobi",
        address: "Mururui, Nairobi",
        pin: { lat: -1.2093, lng: 36.8743 },
      },
      {
        name: "Ongata Rongai",
        town: "Ongata Rongai",
        address: "Ongata Rongai, Ongata Rongai",
        pin: { lat: -1.396, lng: 36.752 },
      },
      {
        name: "Dandora",
        town: "Nairobi",
        address: "Dandora, Nairobi",
        pin: { lat: -1.2604, lng: 36.8899 },
      },
      {
        name: "Tom Mboya Street (CBD)",
        town: "Nairobi",
        address: "Tom Mboya Street, Nairobi CBD",
        pin: { lat: -1.2866, lng: 36.827 },
      },
      {
        name: "Tena Estate (head office)",
        town: "Nairobi",
        address: "Outer Ring Road, Tena Estate",
        pin: { lat: -1.2932, lng: 36.8861 },
      },
      {
        name: "Eastleigh",
        town: "Nairobi",
        address: "Muratina Street, Eastleigh",
        pin: { lat: -1.2724, lng: 36.8449 },
      },
      {
        name: "Huruma",
        town: "Nairobi",
        address: "Huruma, Nairobi",
        pin: { lat: -1.2587, lng: 36.8715 },
      },
      {
        name: "Savannah Donholm",
        town: "Nairobi",
        address: "Savannah Donholm, Nairobi",
        pin: { lat: -1.2927, lng: 36.8989 },
      },
      {
        name: "Ruai",
        town: "Nairobi",
        address: "Kangundo Road, Ruai",
        pin: { lat: -1.2687, lng: 36.9931 },
      },
      {
        name: "Buruburu",
        town: "Nairobi",
        address: "Mumias South Road, Buruburu",
        pin: { lat: -1.2877, lng: 36.8807 },
      },
      {
        name: "Kangemi",
        town: "Nairobi",
        address: "Hinga Road, Kangemi",
        pin: { lat: -1.2664, lng: 36.7488 },
      },
      {
        name: "Syokimau",
        town: "Syokimau",
        address: "Syokimau, Syokimau",
        pin: { lat: -1.376, lng: 36.931 },
      },
      {
        name: "Roasters",
        town: "Nairobi",
        address: "Roasters, Nairobi",
        pin: { lat: -1.2339, lng: 36.8736 },
      },
      {
        name: "Racecourse",
        town: "Nairobi",
        address: "Racecourse, Nairobi",
        pin: { lat: -1.3065, lng: 36.7381 },
      },
      {
        name: "Kamakis",
        town: "Ruiru",
        address: "Kamakis, Ruiru",
        pin: { lat: -1.167, lng: 36.9684 },
      },
      {
        name: "Corner",
        town: "Nairobi",
        address: "Corner, Nairobi",
        pin: { lat: -1.2979, lng: 36.7536 },
      },
      {
        name: "Katani",
        town: "Syokimau",
        address: "Katani, Syokimau",
        pin: { lat: -1.3672, lng: 36.9423 },
      },
      {
        name: "Nairobi West",
        town: "Nairobi",
        address: "Nairobi West, Nairobi",
        pin: { lat: -1.3074, lng: 36.8229 },
      },
      {
        name: "Kitengela",
        town: "Kitengela",
        address: "Kitengela, Kitengela",
        pin: { lat: -1.4751, lng: 36.9585 },
      },
    ],
  },
  "rocky-driving-school": {
    source: src(
      "Rocky branches page",
      "https://rockydrivingschools.com/branches/",
    ),
    pins: "the street or area each branch names; the town for branches outside Nairobi",
    note: "Rocky says it has more than 50 branches; these are the ones its branches page shows.",
    branches: [
      {
        name: "Industrial Area (head office)",
        town: "Nairobi",
        address: "Factory Street, Industrial Area",
        pin: { lat: -1.2904, lng: 36.8382 },
      },
      {
        name: "Buruburu",
        town: "Nairobi",
        address: "Opposite Tea Square",
        pin: { lat: -1.2862, lng: 36.8774 },
      },
      {
        name: "Donholm",
        town: "Nairobi",
        address: "Manyanja Road",
        pin: { lat: -1.2854, lng: 36.8991 },
      },
      {
        name: "Embakasi",
        town: "Nairobi",
        address: "Near Co-operative Bank",
        pin: { lat: -1.3076, lng: 36.9342 },
      },
      {
        name: "Harambee Avenue",
        town: "Nairobi",
        address: "Kagen House",
        pin: { lat: -1.2885, lng: 36.8254 },
      },
      {
        name: "Kangemi",
        town: "Nairobi",
        address: "Near the Total petrol station at the flyover",
        pin: { lat: -1.268, lng: 36.7523 },
      },
      {
        name: "Kasarani",
        town: "Nairobi",
        address: "Seasons, opposite Switch Club, next to Naivas",
        pin: { lat: -1.2125, lng: 36.883 },
      },
      {
        name: "Prestige",
        town: "Nairobi",
        address: "1st Floor, Rehema House, near Prestige Mall",
        pin: { lat: -1.3009, lng: 36.7871 },
      },
      {
        name: "South C",
        town: "Nairobi",
        address: "Opposite Bellevue",
        pin: { lat: -1.3198, lng: 36.8379 },
      },
      {
        name: "Tom Mboya",
        town: "Nairobi",
        address: "Opposite Bata, Tom Mboya Street",
        pin: { lat: -1.2853, lng: 36.8264 },
      },
      {
        name: "Upper Hill",
        town: "Nairobi",
        address: "Between Talanta Plaza and KCB Towers",
        pin: { lat: -1.2941, lng: 36.8129 },
      },
      {
        name: "Utawala",
        town: "Nairobi",
        address: "Opposite Lexo petrol station",
        pin: { lat: -1.2844, lng: 36.9681 },
      },
      {
        name: "Westlands",
        town: "Nairobi",
        address: "Waumini House, Waiyaki Way",
        pin: { lat: -1.2635, lng: 36.8011 },
      },
      {
        name: "Bungoma",
        town: "Bungoma",
        address: "Near Co-operative Bank",
        pin: { lat: 0.7829, lng: 34.7192 },
      },
      {
        name: "Busia",
        town: "Busia",
        address: "Opposite Absa Bank",
        pin: { lat: 0.3712, lng: 34.2648 },
      },
      {
        name: "Eldoret Junction",
        town: "Eldoret",
        address: "Junction",
        pin: { lat: 0.5198, lng: 35.2715 },
      },
      {
        name: "Eldoret Oloo Street",
        town: "Eldoret",
        address: "Oloo Street",
        pin: { lat: 0.525, lng: 35.2761 },
      },
      {
        name: "Eldoret Uganda Road",
        town: "Eldoret",
        address: "Uganda Road, Chekoitel",
        pin: { lat: 0.5207, lng: 35.2595 },
      },
      {
        name: "Garissa",
        town: "Garissa",
        address: "Hilaac Centre, Posta Road",
        pin: { lat: -0.5236, lng: 40.3564 },
      },
      {
        name: "Kakamega",
        town: "Kakamega",
        address: "Otiende Road, opposite Cathedral Mall",
        pin: { lat: 0.4957, lng: 34.8015 },
      },
      {
        name: "Kericho",
        town: "Kericho",
        address: "Kelonet Plaza",
        pin: { lat: -0.321, lng: 35.2261 },
      },
      {
        name: "Kilgoris",
        town: "Kilgoris",
        address: "Near Kenya Forest Service",
        pin: { lat: -1.0084, lng: 34.88 },
      },
      {
        name: "Kisii",
        town: "Kisii",
        address: "Uhuru Plaza",
        pin: { lat: -0.7389, lng: 34.754 },
      },
      {
        name: "Kisumu Alpha House",
        town: "Kisumu",
        address: "Alpha House, opposite Nairobi University",
        pin: { lat: -0.1029, lng: 34.7542 },
      },
      {
        name: "Kisumu Kondele",
        town: "Kisumu",
        address: "Fanana House, Kibugi Road, Kondele",
        pin: { lat: -0.0824, lng: 34.7738 },
      },
      {
        name: "Kisumu Taff Foam",
        town: "Kisumu",
        address: "Taff Foam",
        pin: { lat: -0.1029, lng: 34.7542 },
      },
      {
        name: "Kitengela KCB",
        town: "Kitengela",
        address: "Near KCB Bank",
        pin: { lat: -1.4745, lng: 36.959 },
      },
      {
        name: "Kitengela Namanga Road",
        town: "Kitengela",
        address: "Along Namanga Road",
        pin: { lat: -1.4745, lng: 36.959 },
      },
      {
        name: "Lorgorian",
        town: "Lolgorian",
        address: "Lorgorian town",
        pin: { lat: -1.2109, lng: 34.8297 },
      },
      {
        name: "Meru",
        town: "Meru",
        address: "Opposite Fargo",
        pin: { lat: 0.2255, lng: 37.7773 },
      },
      {
        name: "Nakuru",
        town: "Nakuru",
        address: "Lanet and Pipeline",
        pin: { lat: -0.2803, lng: 36.0712 },
      },
      {
        name: "Ngong Town",
        town: "Ngong",
        address: "Main stage",
        pin: { lat: -1.3666, lng: 36.65 },
      },
      {
        name: "Nyakoe",
        town: "Kisii",
        address: "Kioge Junction",
        pin: { lat: -0.6295, lng: 34.7596 },
      },
      {
        name: "Ogembo",
        town: "Ogembo",
        address: "Along Mosara Road",
        pin: { lat: -0.7996, lng: 34.725 },
      },
      {
        name: "Ongata Rongai",
        town: "Ongata Rongai",
        address: "Opposite the police station",
        pin: { lat: -1.396, lng: 36.752 },
      },
      {
        name: "Ruaka",
        town: "Ruaka",
        address: "Ruaka Square",
        pin: { lat: -1.2056, lng: 36.7845 },
      },
      {
        name: "Thika",
        town: "Thika",
        address: "Near Avenue Hospital",
        pin: { lat: -1.0366, lng: 37.0775 },
      },
    ],
  },
  "wings-driving-school": {
    source: src(
      "Wings branches (about page)",
      "https://wings.co.ke/index.php/about-us/",
    ),
    pins: "the building or street each branch names",
    branches: [
      {
        name: "Nairobi Central (head office)",
        town: "Nairobi",
        address: "1st Floor, Pioneer Building, Tom Mboya Street",
        pin: { lat: -1.2853, lng: 36.8264 },
      },
      {
        name: "Nairobi West",
        town: "Nairobi",
        address: "Nairobi West Shopping Centre, Muhoho Avenue",
        pin: { lat: -1.3076, lng: 36.8232 },
      },
      {
        name: "Eastleigh",
        town: "Nairobi",
        address: "1st Avenue, opposite St. Teresa's Catholic Church",
        pin: { lat: -1.2672, lng: 36.8473 },
      },
      {
        name: "Hurlingham",
        town: "Nairobi",
        address: "Hurlingham Plaza, Argwings Kodhek Road, next to Shell",
        pin: { lat: -1.2951, lng: 36.7982 },
      },
      {
        name: "Parklands",
        town: "Nairobi",
        address: "Highridge, Second Parklands Avenue, next to CITAM",
        pin: { lat: -1.2604, lng: 36.8157 },
      },
      {
        name: "Ngara",
        town: "Nairobi",
        address: "Village Plaza, Fig Tree Road",
        pin: { lat: -1.2757, lng: 36.823 },
      },
    ],
  },
  "prince-driving-school": {
    source: src(
      "Prince brochure and fee structure (PDF)",
      "https://www.princeschools.ac.ke/assets/files/Prince-CollegeDrivingschoolBrochureandFeeStructure.pdf",
    ),
    pins: "the area each branch names",
    branches: [
      {
        name: "Embakasi (head office)",
        town: "Nairobi",
        address: "Embakasi, near AA of Kenya and St. Bakhita Catholic Church",
        pin: { lat: -1.3253, lng: 36.8887 },
      },
      {
        name: "Imara Daima",
        town: "Nairobi",
        address: "Imara Digital Centre, Maziwa Matatu Stage",
        pin: { lat: -1.3232, lng: 36.8796 },
      },
      {
        name: "Tassia",
        town: "Nairobi",
        address: "Tassia stage, next to Bims Plaza",
        pin: { lat: -1.307, lng: 36.8986 },
      },
      {
        name: "Pipeline",
        town: "Nairobi",
        address: "Opposite Pipeline Estate Old Gate",
        pin: { lat: -1.3201, lng: 36.8936 },
      },
      {
        name: "Transami",
        town: "Nairobi",
        address: "Next to Muindi Mweusi Supermarket",
        pin: { lat: -1.3157, lng: 36.8985 },
      },
    ],
  },
  "taawun-driving-school": {
    source: src(
      "Taawun Driving School website",
      "https://www.drivingschool.taawun.co.ke/",
    ),
    pins: "the area: Taawun names only the neighbourhood",
    branches: [
      {
        name: "Kibra",
        town: "Nairobi",
        address: "Kibra, Nairobi",
        pin: { lat: -1.3113, lng: 36.789 },
      },
      {
        name: "Donholm",
        town: "Nairobi",
        address: "Donholm, Nairobi",
        pin: { lat: -1.2992, lng: 36.8887 },
      },
      {
        name: "Lucky Summer",
        town: "Nairobi",
        address: "Lucky Summer, Nairobi",
        pin: { lat: -1.2396, lng: 36.898 },
      },
    ],
  },
  "budget-driving-school": {
    source: src(
      "Budget Driving School website (archived October 2025)",
      "https://web.archive.org/web/20251009022418/https://bds.co.ke/",
    ),
    pins: "the street it names",
    branches: [
      {
        name: "Mombasa (head office)",
        town: "Mombasa",
        address: "Narok Road, ahead of Moons Cinema, Mombasa",
        pin: { lat: -4.0472, lng: 39.6665 },
      },
    ],
  },
  "blixen-auto-driving-school": {
    source: src(
      "Blixen Auto Driving School website",
      "https://www.bads.co.ke/",
    ),
    pins: "the street, mall or area it names",
    branches: [
      {
        name: "Karen",
        town: "Nairobi",
        address: "Rotterdam, Kerarapon, Karen",
        pin: { lat: -1.3245, lng: 36.6683 },
      },
      {
        name: "Kilimani",
        town: "Nairobi",
        address: "Shujah Mall, Kilimani",
        pin: { lat: -1.296, lng: 36.7818 },
      },
      {
        name: "Yaya",
        town: "Nairobi",
        address:
          "Yaya, Kilimani (its site announces the branch without an address)",
        pin: { lat: -1.2932, lng: 36.7876 },
      },
    ],
  },
  "petanns-driving-school": {
    source: src(
      "Petanns contact page",
      "https://enter.petannsdrivingschool.co.ke/contact/",
    ),
    pins: "the street of its head office",
    note: "Petanns says it has over 100 branches in over 15 counties, but its site lists only its head office.",
    branches: [
      {
        name: "Head office",
        town: "Nairobi",
        address:
          "Capital House, next to Ambassadeur Hotel, Moi Avenue, Nairobi CBD",
        pin: { lat: -1.2824, lng: 36.8222 },
      },
    ],
  },
  "stega-driving-school": {
    source: src(
      "Stega contact and branches page",
      "https://stegadrivingschool.com/contact/",
    ),
    pins: "the street of its main branch; the area for the others",
    branches: [
      {
        name: "Nairobi CBD",
        town: "Nairobi",
        address: "Reli Co-op House, Mfangano Street, Nairobi CBD",
        pin: { lat: -1.2866, lng: 36.828 },
      },
      {
        name: "Jevanjee",
        town: "Nairobi",
        address: "Jevanjee Gardens area, Nairobi CBD",
        pin: { lat: -1.2812, lng: 36.8196 },
      },
      {
        name: "Embakasi",
        town: "Nairobi",
        address: "Embakasi, Nairobi",
        pin: { lat: -1.3076, lng: 36.9342 },
      },
      {
        name: "Savannah",
        town: "Nairobi",
        address: "Savannah, Embakasi, Nairobi",
        pin: { lat: -1.2948, lng: 36.8965 },
      },
      {
        name: "Kayole",
        town: "Nairobi",
        address: "Kayole, Nairobi",
        pin: { lat: -1.2667, lng: 36.9194 },
      },
    ],
  },
};

/** A school page's listed branches, if it has a list. */
export function listedBranches(slug: string): BranchList | undefined {
  return LISTED_BRANCHES[slug];
}
