const CATEGORIES = {
  "Gaming": {
    "Consoles": ["game console", "gaming console", "playstation", "ps5", "xbox", "~console"],
    "Handhelds": ["handheld console", "handheld game", "retro handheld", "steam deck", "rog ally", "nintendo switch", "game boy", "gba", "~handheld"],
    "Controllers": ["controller", "gamepad", "joystick", "!joy-con", "!joycon", "thumb grip"],
    "Repair Parts": ["!flex cable", "!ribbon cable"],
    "Games": ["video game", "game card", "~game", "~edition"],
    "PC Gaming": ["gaming keyboard", "gaming mouse", "gaming monitor", "gaming pc", "gaming laptop", "graphics card", "gpu", "!mouse pad", "~keyboard", "~mouse", "~monitor"],
    "Accessories": ["gaming headset", "gaming chair", "~headset", "~dock", "~stand", "~case", "~charger", "~grip", "~skin", "~mount"],
    "*": ["gaming", "nintendo"]
  },
  "Phones": {
    "Phones": ["smartphone", "cell phone", "unlocked phone", "foldable phone"],
    "Cases": ["!phone case", "~case", "~cover", "~wallet"],
    "Screen Protectors": ["screen protector", "tempered glass"],
    "Chargers": ["phone charger", "wireless charger", "power bank", "magsafe", "~charger", "~cable"],
    "Mounts and Grips": ["phone mount", "phone holder", "phone stand", "!popsocket", "!popgrip", "~mount", "~holder", "~stand", "~grip"],
    "*": ["!iphone", "samsung galaxy", "google pixel", "phone"]
  },
  "Tech": {
    "Computers": ["laptop", "tablet", "ipad", "mini pc", "desktop computer", "chromebook", "macbook"],
    "Storage": ["ssd", "hdd", "hard drive", "flash drive", "usb drive", "memory card", "sd card", "!microsd", "nas", "dvd"],
    "PC Parts": ["processor", "cpu", "motherboard", "ram", "power supply", "pc case", "cpu cooler", "!thermal putty", "!thermal paste"],
    "Keyboards and Mice": ["keyboard", "mouse", "!wireless mouse", "keycap", "mechanical switch"],
    "Screens and Projectors": ["monitor", "tv", "television", "projector", "!mini projector", "monitor arm"],
    "Audio": ["headphone", "earbud", "headset", "speaker", "soundbar", "microphone", "earphone", "!earbuds earphones", "!wireless earbud", "!airpods"],
    "Cables and Power": ["usb", "hdmi", "cable", "adapter", "charger", "charging station", "power strip", "surge protector", "extension cord", "usb hub", "docking station"],
    "Networking": ["!wifi adapter", "!wireless adapter", "router", "ethernet", "modem", "wifi extender", "wifi adapter", "network switch"],
    "Cameras": ["camera", "webcam", "doorbell", "cam", "cam pan", "!security camera", "dash cam", "tripod"],
    "3D Printing": ["!3d printer", "filament", "!3d print", "pla", "petg"],
    "Smart Watches": ["!apple watch", "smartwatch", "smart watch", "fitness tracker", "watch band", "!iwatch"]
  },
  "Kitchen": {
    "Cookware": ["cookware", "!cast iron", "pan", "pot", "skillet", "wok", "dutch oven", "griddle"],
    "Baking": ["!rolling pin", "!baking mat", "!baking sheet", "bakeware", "baking", "!cake pan", "!cake strip", "!cupcake", "cookie cutter", "piping bag", "muffin", "pie weight", "!cake decoration", "!bread bag", "!silicone bread maker", "cake", "~bread"],
    "Appliances": ["blender", "toaster", "air fryer", "coffee maker", "bread maker", "microwave", "slow cooker", "kettle", "espresso machine", "mixer", "ice maker", "!milk frother", "~small appliance"],
    "Drinkware": ["mug", "!tumbler", "water bottle", "cup", "drinking glass", "wine glass"],
    "Tableware": ["!silverware", "!flatware", "!dinnerware", "plate", "bowl", "serving tray"],
    "Utensils": ["spatula", "kitchen knife", "kitchen knives", "chef knife", "cutting board", "measuring cup", "peeler", "tongs", "utensil", "can opener", "!basting", "!oil dispenser"],
    "Food Storage": ["!food storage", "lunch box", "!food container", "spice rack", "!rice container", "airtight", "flour", "~container", "~canister", "~jar"],
    "Food and Drink": ["coffee", "tea", "snack", "candy", "chocolate", "seasoning", "sauce"],
    "Linens and Mitts": ["!oven mitt", "!oven glove", "!kitchen towel", "!dish towel", "!tea towel", "apron"],
    "Sink and Counter": ["dish rack", "!faucet", "dish soap", "sponge holder"],
    "*": ["kitchen"]
  },
  "Home": {
    "Decor": ["decor", "vase", "candle", "candle holder", "picture frame", "tapestry", "ornament", "mirror", "!pillow cover", "artificial flower", "!artificial bonsai", "!bonsai", "figurine", "statue", "!display stand", "~pediment", "!sand art", "tabletop fountain", "water fountain"],
    "Wall Art": ["!wall art", "!poster", "canvas art", "art print", "~canvas"],
    "Wall Decals": ["!wall decal", "!wall sticker", "!sticker decal", "!glow in the dark star", "~decal", "~peel and stick"],
    "Window Film": ["!window film", "!privacy film", "!window privacy", "!window cling"],
    "Outlet and Switch Covers": ["!outlet cover", "!switch cover", "!light switch", "!switch plate", "!outlet plate", "~wall plate", "~duplex"],
    "Lighting": ["lamp", "led light", "light", "!night light", "string light", "light bulb", "lantern", "chandelier", "!closet light", "!grow light"],
    "Bedding": ["bedding", "pillow", "blanket", "!throw blanket", "comforter", "sheet set", "mattress", "duvet", "bed sheet", "quilt", "!floor pillow", "!floor cushion"],
    "Sofas and Chairs": ["!sofa", "!couch", "!loveseat", "!dining chair", "!accent chair", "futon", "chair", "stool", "recliner"],
    "Cabinets and Tables": ["furniture", "desk", "table", "bookshelf", "shelf", "shelves", "cabinet", "!pantry cabinet", "!pantry", "dresser", "nightstand", "bed frame"],
    "Shelf and Drawer Liners": ["!shelf liner", "!drawer liner", "!cabinet liner", "!contact paper", "!wallpaper", "!peel and stick paper"],
    "Room Dividers": ["!room divider", "!folding privacy screen"],
    "Curtains and Blinds": ["!curtain", "!rod pocket", "!roller shade", "!blackout shade", "!mini blind", "blinds", "holdback", "tieback", "drapery"],
    "Rugs and Mats": ["rug", "!door mat", "!doormat", "!kitchen mat", "!kitchen rug", "floor mat"],
    "Bathroom": ["!shower curtain", "!bath mat", "!bath pillow", "!bath neck", "!bathtub pillow", "!hand towel", "!towel rack", "!towel holder", "!towel bar", "towel", "shower head", "toilet", "soap dispenser", "bathroom"],
    "Laundry": ["!laundry", "!clothesline", "!clothes drying", "ironing board", "detergent"],
    "Cleaning": ["vacuum", "mop", "broom", "cleaner", "cleaning", "trash can", "!air freshener", "!air purifying"],
    "Organizing": ["storage bin", "organizer", "storage box", "storage bag", "basket", "hanger", "hook", "storage rack", "!key holder", "!overhead garage"],
    "Heating and Air": ["fan", "!ceiling fan", "heater", "air purifier", "humidifier", "air conditioner", "dehumidifier"],
    "Locks and Smart Home": ["!door lock", "!door knob", "!keyless entry", "smart plug", "smart bulb", "!smart lock", "alexa", "echo dot", "thermostat"]
  },
  "Holidays and Parties": {
    "Hanukkah": ["hanukkah", "chanukah", "!dreidel", "menorah", "passover"],
    "Christmas": ["christmas", "stocking stuffer", "xmas"],
    "Halloween": ["halloween"],
    "Party and Gifts": ["party supplies", "!gift bag", "gift box", "party favor", "balloon", "!greeting card", "!pregnancy announcement", "!announcement", "!daddy to be", "!expecting dad", "!employee appreciation", "!motivational gift"]
  },
  "Garden and Outdoor": {
    "Plants": ["planter", "!plant stand", "!plant shelf", "plant holder", "plant pot", "!plant picture frame", "flower pot", "seed", "succulent", "~plant"],
    "Gardening": ["garden", "gardening", "!garden hose", "hose", "lawn", "sprinkler", "pruner"],
    "Camping": ["camping", "tent", "sleeping bag", "hammock", "camp stove", "backpacking", "hiking", "!water filter"],
    "Patio": ["patio", "grill", "outdoor rug", "fire pit", "outdoor furniture", "pool", "!shade sail", "!picnic table", "walkway", "pathway"],
    "Pest Control": ["!mosquito", "insect", "bug zapper", "!repeller"],
    "Sports": ["fishing", "bicycle", "bike", "!bike rack", "!bike seat", "dumbbell", "yoga mat", "kayak", "golf", "exercise"]
  },
  "Fashion": {
    "Tops": ["shirt", "t-shirt", "tee", "sweater", "hoodie", "blouse", "tank top", "sweatshirt", "cardigan", "bodysuit", "body suit", "camisole", "tunic", "crop top", "pullover", "~top"],
    "Swimwear": ["swimsuit", "swimwear", "bikini", "tankini", "bathing suit", "swim trunk", "swim shorts", "swim top", "rash guard", "~swim"],
    "Bottoms": ["jeans", "pants", "shorts", "leggings", "skirt", "joggers", "trousers"],
    "Dresses": ["dress", "gown", "romper", "jumpsuit"],
    "Outerwear": ["jacket", "coat", "vest", "parka", "raincoat", "!rain poncho", "!rain suit"],
    "Shoes": ["!dress shoe", "!ballet flat", "shoe", "sneaker", "boot", "sandal", "slipper", "heels", "loafer", "!shoelace", "!insole"],
    "Watches and Jewelry": ["watch", "necklace", "bracelet", "!earring", "jewelry", "!engagement ring", "~ring", "pendant", "!pin badge", "!keychain"],
    "Piercings": ["!daith", "!septum", "!tragus", "!nose ring", "!belly button ring", "!nipple ring", "!piercing", "cartilage"],
    "Crowns and Tiaras": ["!crown", "!tiara", "headpiece"],
    "Hats": ["!sun hat", "!sun-hat", "!bucket-hat", "!baseball hat", "hat", "beanie", "visor", "~cap"],
    "Bags": ["handbag", "purse", "backpack", "tote bag", "!crossbody", "wallet", "duffel", "luggage"],
    "Accessories": ["scarf", "glove", "belt", "sunglasses", "sock", "bandana", "headband", "!leg wrap", "garter"],
    "Bras and Lingerie": ["!bra", "bralette", "!lingerie", "underwear", "boxer brief", "nightgown"],
    "Sleepwear": ["!pajama", "robe", "nightwear", "sleepwear"],
    "Costumes and Renaissance": ["!costume", "!cosplay", "!medieval", "!renaissance", "!viking", "!steampunk", "!corset", "cloak", "cape", "larp", "knight armor", "leather armor", "!goth", "gothic", "pirate", "!plague doctor", "elf ear", "dragon wing", "kilt"],
    "*": ["accessories"]
  },
  "Beauty": {
    "Makeup": ["makeup", "lipstick", "eyeshadow", "mascara", "foundation", "eyeliner", "concealer", "!face glitter"],
    "Skincare": ["skincare", "lotion", "serum", "moisturizer", "sunscreen", "face wash", "!blackhead", "!tattoo aftercare"],
    "Wigs": ["!wig", "!costume wig", "!cosplay wig"],
    "Hair": ["shampoo", "conditioner", "hair dryer", "hair", "curling iron", "!hair brush", "!hair removal"],
    "Nails": ["nail polish", "nail", "!press on nail"],
    "Fragrance": ["perfume", "cologne", "fragrance", "body spray"],
    "Shaving": ["!razor", "shaver", "beard", "trimmer"]
  },
  "Health": {
    "Vitamins": ["vitamin", "supplement", "protein powder", "probiotic", "magnesium", "gummies", "b12", "lozenge"],
    "Care": ["first aid", "bandage", "thermometer", "massager", "heating pad", "knee brace", "toothbrush", "toothpaste", "pill organizer", "!kinesiology tape", "!cold therapy", "ice pack", "neuropathy", "morning sickness"],
    "Face Masks": ["!disposable face mask", "!3 ply", "face mask"],
    "Intimate": ["!vibrator", "!vibrating", "!butt plug", "!prostate", "lubricant"]
  },
  "Baby": {
    "Diapering": ["diaper", "baby wipe", "changing pad"],
    "Feeding": ["baby formula", "sippy", "highchair", "!high chair", "baby bottle", "pacifier", "!bib", "!teether", "!transition cup", "~cup"],
    "Clothing": ["!onesie", "baby clothes", "!baby bodysuit", "!snowsuit", "~bodysuit", "~romper", "~jumpsuit", "~costume", "~outfit", "~clothes", "~clothing", "~suit", "~coat", "~jacket", "~pants", "~sweater", "~dress", "~shirt", "~pajama", "~sleep and play", "~hooded"],
    "Hats and Accessories": ["~hat", "~beanie", "~cap", "~mitten", "~glove", "~sock", "~scarf", "~headband", "~sunglasses", "~bow"],
    "Shoes": ["~shoe", "~boot", "~sneaker", "~sandal", "~slipper", "~bootie"],
    "Strollers and Travel": ["!stroller", "!car seat", "!carseat", "baby carrier", "!child airplane"],
    "Nursery and Bath": ["crib", "bassinet", "swaddle", "~blanket", "~bath", "~frame", "~curtain"],
    "Safety": ["!baby gate", "!baby monitor", "!baby proof", "!babyproof", "!child proof", "~gate", "~monitor", "~safety", "~lock"],
    "Health and Grooming": ["nasal aspirator", "!baby lotion", "~grooming", "~lotion", "~shampoo", "~thermometer", "~toothbrush"],
    "Toys and Learning": ["tummy time", "~toy", "~sensory", "~learning", "~abc"],
    "*": ["toddler", "baby", "infant", "newborn"]
  },
  "Toys": {
    "Building": ["!lego", "!building block", "!magnetic tile", "model kit", "building set"],
    "Games and Puzzles": ["board game", "card game", "!puzzle", "trading card", "playing card", "!dice"],
    "Figures and Plush": ["action figure", "plush", "stuffed animal", "doll", "funko pop"],
    "Vehicles": ["rc car", "remote control car", "drone", "toy car", "train set"],
    "Pool and Outdoor Play": ["!beach ball", "!float chair", "!pool float", "!sand & water", "!water table", "!sandbox", "inflatable", "swing set", "~pool raft"],
    "Sensory and Fidget": ["!fidget", "!sensory toy", "slime"],
    "Learning": ["montessori", "preschool", "!felt board"],
    "*": ["toy", "kids toy"]
  },
  "Crafts and Office": {
    "Art Supplies": ["marker", "paint", "paint brush", "colored pencil", "sketchbook", "art supplies", "resin"],
    "Sewing and Yarn": ["!yarn", "crochet", "sewing", "fabric", "knitting", "embroidery", "!embroidery wool", "!applique"],
    "Craft Supplies": ["craft", "bead", "sticker", "vinyl", "glue gun", "diamond painting", "scrapbook"],
    "Stationery": ["!stationery", "!envelope", "!wax seal", "!sealing wax", "!bookmark", "letter size", "!photo album"],
    "Pens": ["!ballpoint", "!novelty pen", "!syringe pen", "pen", "pencil"],
    "Office": ["notebook", "planner", "!padfolio", "!file folder", "stapler", "printer", "!ink cartridge", "label maker", "desk organizer", "!keyboard shortcut", "!excel sticker", "!price tag gun", "tagging gun"],
    "*": ["office"]
  },
  "Books": {
    "Comics and Manga": ["manga", "comic", "graphic novel"],
    "Cookbooks": ["cookbook", "~recipe", "~cooking", "~baking", "~kitchen"],
    "Kids": ["picture book", "!board book", "children's book", "!activity book", "!coloring book", "!book for kids", "!i spy", "~kid", "~children", "~bedtime", "~toddler", "~baby", "~babies", "~little", "~my first", "~corduroy", "~hanukkah", "~chanukah", "~christmas", "~turkey"],
    "Mental Health and Recovery": ["!counseling", "!therapy worksheets", "!therapy questions", "~therapy", "~therapist", "~addiction", "~substance", "~recovery", "~dbt", "~cbt", "~ptsd", "~mindfulness", "~coping", "~motivational interviewing", "~mental health", "~psychology", "~autism", "~trauma", "~anxiety", "~emotionally", "~relapse"],
    "Pregnancy and Parenting": ["~pregnancy", "~pregnant", "~expecting", "!parenting", "~motherhood", "~mom", "~dad", "~after loss"],
    "Faith": ["~jewish", "~torah", "~shabbat", "~bible", "~prayer", "~faith", "~god"],
    "Biography and History": ["memoir", "biography", "autobiography", "~history", "~war", "~true story", "~my father", "~my mother", "~convention"],
    "Study": ["textbook", "study guide", "~exam", "~dictionary", "~grammar", "~handbook"],
    "Fiction": ["novel", "~thriller", "~mystery", "~romance", "~stories"],
    "*": ["book", "workbook", "author", "paperback", "hardcover", "!guided journal"]
  },
  "Pets": {
    "Dogs": ["dog", "puppy", "for dogs", "leash"],
    "Cats": ["cat", "kitten", "for cats", "litter", "litter box", "catnip"],
    "Birds": ["bird cage", "birdcage", "parakeet", "parrot", "~bird"],
    "Small Animals": ["hamster", "guinea pig", "rabbit hutch", "~small animal"],
    "Fish and Reptiles": ["aquarium", "fish tank", "reptile", "terrarium"],
    "Supplies": ["pet", "for pets", "pet food", "chew", "treat", "pet collar"]
  },
  "Tools": {
    "Power Tools": ["drill", "!table saw", "saw", "sander", "!planer", "!oscillating tool", "impact driver", "power tool", "angle grinder", "dewalt", "milwaukee", "craftsman"],
    "Shop Vacuums": ["!shop vacuum", "!shop vac", "!vacuum switch", "dust collection"],
    "Hand Tools": ["wrench", "!screwdriver", "pliers", "hammer", "tape measure", "socket set", "tool set", "utility knife", "hex key", "!countersink", "~knife"],
    "Hardware": ["hardware", "!deck screw", "screw", "bolt", "tape", "glue", "adhesive", "caulk", "zip tie", "magnet"],
    "Home Repair": ["!repair kit", "!grip tape", "!anti slip tape", "!hinge", "!garage door oil"],
    "Electrical": ["soldering", "multimeter", "wire connector", "circuit breaker", "battery", "heat shrink", "!leak detector"],
    "Tool Storage": ["tool box", "tool bag", "tool chest"],
    "*": ["tool"]
  },
  "Automotive": {
    "Car Electronics": ["obd2", "car stereo", "code reader", "scanner tool", "!light bar"],
    "Car Accessories": ["!car cover", "!cargo net", "!car boat", "car", "truck", "vehicle", "key fob", "seat cover", "license plate", "!car door protector", "!tire wall mount", "~interior accessories", "~exterior accessories"],
    "Parts and Care": ["tire", "wiper", "!wiper arm", "!windshield washer", "windshield", "brake", "!brake pad", "motor oil", "car wash", "spark plug", "headlight"]
  },
  "Uncategorized": {}
};

const KINDS = {
  "Gaming": { "Nintendo": ["nintendo", "switch"], "PlayStation": ["playstation", "ps5", "ps4"], "Xbox": ["xbox"], "Steam Deck": ["steam deck"] },
  "Fashion": { "Women": ["women", "woman", "ladies"], "Men": ["men", "man"], "Kids": ["kid", "boy", "girl", "toddler"], "*": "Unisex" },
  "Fashion > Bras and Lingerie": { "Lingerie Sets": ["!lingerie", "nightgown", "babydoll"], "Bras": ["bra", "bralette"] },
  "Fashion > Costumes and Renaissance": {
    "Armor": ["!armor", "!arm guard", "spaulder", "bracer"], "Corsets": ["!corset"],
    "Cloaks and Capes": ["!cloak", "!cape", "shawl"], "Headwear": ["!hat", "!snood", "headwear", "headdress"],
    "Jackets and Vests": ["!jacket", "!coat", "!vest", "!waistcoat"], "Pants": ["!pants", "!trousers"],
    "Shirts and Dresses": ["shirt", "dress"], "Masks and Props": ["!mask", "!ear", "!staff", "!wing", "prop"], "Shoes and Boots": ["!boot"]
  },
  "Fashion > Hats": { "Sun Hats": ["!sun hat", "!sun-hat", "visor", "!wide brim", "bucket"], "Baseball Caps": ["baseball"], "Winter Hats": ["beanie", "winter", "trapper"] },
  "Fashion > Piercings": {
    "Belly and Nipple": ["!belly", "!navel", "!nipple"], "Daith": ["!daith"], "Nose and Septum": ["!septum", "!nose ring"], "Ear": ["tragus", "cartilage", "helix"]
  },
  "Fashion > Watches and Jewelry": {
    "Earrings": ["!earring"], "Pins and Keychains": ["!pin badge", "!keychain", "!key chain"], "Rings": ["!ring"], "Necklaces": ["!necklace", "pendant"], "Bracelets": ["!bracelet"], "Watches": ["!watch"]
  },
  "Beauty > Wigs": { "Wig Stands": ["!wig stand", "!wig holder"], "Long Wigs": ["!long", "26 inch"], "Short Wigs": ["short", "bob"] },
  "Books > Kids": {
    "Hanukkah": ["!hanukkah", "!chanukah"], "Christmas": ["!christmas"], "Board Books": ["board book"],
    "Learning": ["steam", "solar system", "learning", "words", "alphabet", "science"], "Feelings": ["feeling", "feel", "empathy", "emotion"], "*": "Stories"
  },
  "Books > Mental Health and Recovery": {
    "Addiction and Recovery": ["!addiction", "!substance", "!alcohol", "recovery", "relapse", "drug"],
    "DBT and CBT": ["dbt", "cbt", "dialectical", "cognitive behavior", "cognitive behavioral"],
    "Autism": ["autism", "neurodiversity"], "Trauma": ["trauma", "ptsd"],
    "Counseling and Coping": ["counseling", "therapy", "interviewing", "coping", "anxiety"], "*": "Psychology"
  },
  "Home > Lighting": {
    "Night Lights": ["!night light", "nightlight"], "Grow Lights": ["!grow light"], "Projector Lights": ["!projector light"], "Lamps": ["lamp"],
    "String Lights": ["string light", "net light", "vine light", "fairy light"], "Closet Lights": ["closet light"]
  },
  "Home > Sofas and Chairs": { "Dining Chairs": ["dining"], "Sofas": ["sofa", "couch", "loveseat", "love seat"], "Office Chairs": ["office chair", "desk chair"], "Stools": ["stool"] },
  "Home > Bathroom": {
    "Towel Racks": ["!towel rack", "!towel holder", "!towel bar"], "Bath Pillows": ["!bath pillow", "!bathtub pillow", "!bath neck"], "Towels": ["towel"],
    "Shower Curtains": ["!shower curtain"], "Bath Mats": ["!bath mat"], "Jars and Holders": ["jar", "holder", "dispenser"]
  },
  "Home > Curtains and Blinds": { "Holdbacks": ["!holdback", "!tieback"], "Shades and Blinds": ["!roller shade", "!mini blind", "blind", "shade"], "Curtains": ["!curtain"] },
  "Home > Wall Decals": {
    "Dinosaurs": ["!dinosaur", "!dino"], "Trees and Nature": ["!tree", "forest", "mountain", "!leaves", "vine", "flower"], "Books and Reading": ["book", "reading"],
    "Stars and Space": ["star", "planet"], "Doors": ["door"]
  },
  "Home > Wall Art": { "Forest and Mountains": ["forest", "mountain", "nature", "lake"], "Classroom": ["classroom"], "Flowers": ["floral", "flower"] },
  "Home > Outlet and Switch Covers": {
    "Flowers and Plants": ["!floral", "!flower", "!wildflower", "!botanical", "!bell-flora", "!peony", "leaf"], "Birds and Animals": ["bird", "swan", "animal", "butterfly"],
    "Nature": ["forest", "mountain", "sunrise"], "*": "Other Designs"
  },
  "Home > Decor": {
    "Vases and Flowers": ["!vase", "!artificial", "bonsai", "faux"], "Candles and Fountains": ["!candle holder", "!candle", "!fountain", "!sand art"],
    "Figurines and Signs": ["figurine", "statue", "sign", "plaque", "display stand"], "Frames and Pillow Covers": ["frame", "shelf", "!pillow cover"]
  },
  "Kitchen > Baking": {
    "Baking Mats": ["!baking mat", "!pastry mat"], "Cake Decorating": ["!cupcake", "!cake decoration", "topper"], "Bread": ["!bread"], "Baking Tools": ["rolling pin", "pie weight", "cake strip", "baking bean"]
  },
  "Tech > Smart Watches": { "Bands": ["!band"], "Cases": ["!case", "screen protector"], "Chargers": ["!charger", "charging"] }
};

const REST_GROUP = { "Books": "More Books" };

const SPLIT_SUBGROUP_AT = 8;
const MIN_FOUND_GROUP = 3;

const FILLER = new Set(("set sets kit kits pack packs pcs pc piece pieces count ct inch inches ft feet cm mm oz lb lbs ml " +
  "size sizes small medium large xl xxl mini pro max plus ultra lite new gen generation version model series style styles " +
  "black white red blue green pink purple gray grey brown gold silver beige yellow orange clear multicolor color colors " +
  "women womens women's men mens men's kids kid's boys girls adults adult unisex gift gifts bundle v").split(" "));

const SEPARATOR = /\s+[|\u2013\u2014-]\s+|[,|([:;]|\s(?:for|with|w\/|by|in|from|that|to)\s/i;
const AUDIENCE = {
  "Pets": /\bfor (?:\w+ ){0,3}(?:dog|cat|pet|pupp(?:y|ie)|kitten)s?\b/i,
  "Baby": /\btoddler (?:boy|girl)s?\b|\b(?:toddler|baby)\b.*\b\d{1,2}T\b|\bfor (?:\w+ ){0,2}(?:bab(?:y|ie)|infant|newborn|toddler)s?\b|\b(?:infant|newborn)\b|\bbaby (?:boy|girl|infant|toddler|bath)s?\b|\bunisex baby\b|^\S+ baby\b/i
};

function isForAdults(title) {
  return /\b(?:women|woman|ladies|men|man)(?:['\u2019]?s)?\b/i.test(title) &&
    !/\b(?:bab(?:y|ies)|infant|newborn|toddler|nursing)s?\b/i.test(title);
}

const FOR_LITTLE_ONES = /\b(?:toddler|infant|newborn|baby (?:boy|girl))s?\b/i;

const HOLIDAY_DECOR = /^(?!.*\bcostume).*\b(?:hanukkah|chanukah|christmas|halloween|easter|thanksgiving)\b.*\b(?:decor|decorations?|lights?|projector|garland|window clings?|pillow covers?|wreath|ornaments?|gift boxes)\b/i;

const AUDIENCE_SCORE = { "Pets": 6, "Baby": 10 };

function wordPattern(word) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const body = /[^aeiou]y$/.test(word) ? escaped.slice(0, -1) + "(?:y|ies)" : escaped + "(?:s|es)?";
  return { any: new RegExp(`\\b${body}\\b`, "i"), last: new RegExp(`\\b${body}$`, "i") };
}

function compile(groups) {
  return Object.entries(groups).filter(([, words]) => Array.isArray(words)).map(([name, words]) => ({
    name,
    words: words.map(word => ({ general: word[0] === "~", sure: word[0] === "!", ...wordPattern(word.replace(/^[~!]/, "")) }))
  }));
}

const CATEGORY_RULES = Object.entries(CATEGORIES).map(([name, groups]) => ({ name, groups: compile(groups) }));
const KIND_RULES = Object.fromEntries(Object.entries(KINDS).map(([name, kinds]) => [name, compile(kinds)]));

const titleCache = new Map();
function readTitle(original) {
  let parts = titleCache.get(original);
  if (!parts) {
    const title = original.normalize("NFKC").replace(/\u2019/g, "'");
    const segments = title.split(SEPARATOR).map(s => s.trim()).filter(Boolean);
    const head = segments.find(s => s.split(/\s+/).length > 1) || segments[0] || title;
    const words = head.split(/\s+/).filter(w => /^[a-z][a-z'\u2019-]*$/i.test(w) || /^[34]d$/i.test(w));
    while (words.length > 1 && FILLER.has(words[words.length - 1].toLowerCase())) words.pop();
    parts = { title, head, product: words.join(" "), noun: words[words.length - 1] || "" };
    titleCache.set(original, parts);
  }
  return parts;
}

function scoreWords(words, { title, head, product }, useGeneral) {
  let score = 0;
  for (const word of words) {
    if (word.general && !useGeneral) continue;
    if (word.last.test(product)) score += word.sure ? 14 : 5;
    else if (word.any.test(head)) score += word.sure ? 10 : 3;
    else if (word.any.test(title)) score += word.sure ? 5 : 1;
  }
  return score;
}

function bestOf(list, scoreOf) {
  let best = null;
  let bestScore = 0;
  for (const entry of list) {
    const score = scoreOf(entry);
    if (score > bestScore) {
      best = entry.name;
      bestScore = score;
    }
  }
  return best;
}

function remember(title, key, find) {
  const parts = readTitle(title);
  parts.answers ??= {};
  if (!(key in parts.answers)) parts.answers[key] = find(parts);
  return parts.answers[key];
}

function isBook({ url, book }) {
  return book || /\/(?:dp|gp\/product)\/\d{9}[\dX](?![A-Z0-9])/i.test(url || "");
}

let itemTypes = {};

function typeOf({ url }) {
  const crumbs = itemTypes[url?.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i)?.[1]];
  return crumbs?.length ? crumbs : null;
}

const DEPARTMENTS = [
  [/^(?:Books|Kindle Store|Audible)/, "Books"],
  [/Smart ?watch|Wearable Tech/, "Tech"],
  [/^Clothing.* > Baby\b|^Baby/, "Baby"],
  [/^Clothing|^Amazon Fashion|^Sports.* > (?:Clothing|Shoes)\b/, "Fashion"],
  [/3D Print|Additive Manufact/, "Tech"],
  [/Wall Stickers|Wall Decal|Wallpaper/, "Home"],
  [/Dress Up|Costumes/, "Fashion"],
  [/Party Supplies|Seasonal D\S+cor|Greeting Cards/, "Holidays and Parties"],
  [/^Toys/, "Toys"],
  [/^Home & Kitchen > Kitchen|^Kitchen|^Grocery|^Appliances/, "Kitchen"],
  [/^Home|^Furniture|Household Supplies|^Tools.* > (?:Lighting|Light Bulbs|Ceiling Fans|Kitchen & Bath|Wall Plates|Door Locks|Wallpaper)/, "Home"],
  [/^Tools|^Industrial/, "Tools"],
  [/^Patio|^Sports/, "Garden and Outdoor"],
  [/^Health/, "Health"],
  [/^Beauty/, "Beauty"],
  [/^Video Games/, "Gaming"],
  [/^Cell Phones/, "Phones"],
  [/^Electronics|^Computers/, "Tech"],
  [/^Office|^Arts, Crafts/, "Crafts and Office"],
  [/^Pet/, "Pets"],
  [/^Automotive/, "Automotive"]
];

function categoryOfCrumbs(crumbs) {
  const names = crumbs.length > 1 && /^Handmade/.test(crumbs[0]) ? crumbs.slice(1) : crumbs;
  const path = names.join(" > ");
  return DEPARTMENTS.find(([pattern]) => pattern.test(path))?.[1] || names[0].replaceAll(">", "").slice(0, 40);
}

function scoreCategory({ name, groups }, title, parts) {
  if (name === "Baby" && isForAdults(title)) return -Infinity;
  if (name === "Fashion" && FOR_LITTLE_ONES.test(parts.head) && !isForAdults(title)) return -Infinity;
  return groups.reduce((sum, group) => sum + scoreWords(group.words, parts, false), 0) +
    (AUDIENCE[name]?.test(title) ? AUDIENCE_SCORE[name] : 0) +
    (name === "Phones" && phoneModel(title) ? 10 : 0) +
    (name === "Holidays and Parties" && HOLIDAY_DECOR.test(parts.head) ? 16 : 0);
}

function needsLookup(item) {
  if (item.category || !item.url) return false;
  const key = item.url.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i)?.[1];
  if (!key || itemTypes[key]) return false;
  if (!subgroupByWords(item, classifyProduct(item))) return true;
  if (isBook(item)) return false;
  return remember(item.title, "unsure", parts => {
    const [best, second] = CATEGORY_RULES.map(rule => scoreCategory(rule, item.title, parts)).sort((a, b) => b - a);
    return best < 8 || best - second < 3;
  });
}

const AMAZON_SCORE = 10.5;

function classifyProduct(item) {
  if (isBook(item)) return "Books";
  const { title } = item;
  const crumbs = typeOf(item);
  const amazon = crumbs && categoryOfCrumbs(crumbs);
  if (amazon === "Pets" || amazon && !CATEGORIES[amazon]) return amazon;
  return remember(title, `category ${amazon || ""}`, parts =>
    bestOf(CATEGORY_RULES, rule => scoreCategory(rule, title, parts) + (rule.name === amazon ? AMAZON_SCORE : 0)) || "Uncategorized");
}

function similarSearch(item) {
  const { title } = item;
  let words = isBook(item) ? title.split(/[:(|]/)[0].split(/\s+/) : readTitle(title).product.split(" ");
  if (words.length > 2 && /^[A-Z]{3,}$/.test(words[0])) words = words.slice(1);
  if (words.join("").length < 4) words = title.split(/\s+/);
  words = isBook(item) ? words.slice(0, 10) : words.slice(-8);
  return "https://www.amazon.com/s?k=" + encodeURIComponent(words.join(" ").trim()).replace(/%20/g, "+");
}

function singular(word) {
  return word.toLowerCase()
    .replace(/ies$/, "y")
    .replace(/(ch|sh|ss|x)es$/, "$1")
    .replace(/([^su])s$/, "$1");
}

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}

function foundGroupName(items) {
  const forms = groupBy(items, item => readTitle(item.title).noun.toLowerCase());
  const [form] = [...forms].sort((a, b) => b[1].length - a[1].length)[0];
  return form[0].toUpperCase() + form.slice(1);
}

const PHONE_MODELS = [
  [/\biphone\s*(\d{1,2}|se|xs|xr|x|air)(?!\d)((?:\s*(?:pro|max|plus|mini|air|ultra|e))*)\b/gi, "iPhone "],
  [/\bgalaxy\s*(z\s*(?:fold|flip)\s*\d*|(?:s|a|m|note)\s*\d{1,3})((?:\s*(?:ultra|plus|fe|edge|\+))*)/gi, "Galaxy "],
  [/\bpixel\s*(\d{1,2}a?)(?!\d)((?:\s*(?:pro|xl|fold))*)/gi, "Pixel "],
  [/\b(?:motorola|moto)\s*((?:g|e|edge|razr)\s*\d*)()/gi, "Moto "],
  [/\boneplus\s*(\d{1,2})(r|t|(?:\s*pro)?)\b/gi, "OnePlus "]
];
const SEVERAL_PHONES = /\b(?:iphone|galaxy|pixel)\s*[as]?\d{1,2}\s*(?:[\/&,+]|and|or)\s*(?:iphone\s*)?[as]?\d{2}(?!\d)(?!\s*(?:pcs?|packs?|ft|feet|inch|in|w|mm|x)\b)/i;
const NOT_FOR_ONE_PHONE = /\b(?:charger|charging|cable|power bank|mount|stand|tripod|popsocket|popgrip|earbud|headphone|adapter)s?\b/i;

function phoneModel(title) {
  const { product, head, title: plain } = readTitle(title);
  if (NOT_FOR_ONE_PHONE.test(product || head)) return null;
  const tidy = text => text.trim().replace(/\s+/g, " ").replace(/[a-z]+/gi, word =>
    word.length < 3 ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1).toLowerCase());
  if (SEVERAL_PHONES.test(plain)) return ["Several Models"];
  const found = new Map();
  for (const [pattern, maker] of PHONE_MODELS) {
    for (const [, model, version] of plain.matchAll(pattern)) {
      const major = maker + tidy(model).replace(/^(\d+)A$/, "$1a");
      if (!found.has(major)) found.set(major, new Set());
      found.get(major).add((major + " " + tidy(version)).trim().replace(/(\d) (?:E|e)$/, "$1e").replace(" +", "+"));
    }
  }
  if (!found.size) return null;
  if (found.size > 1) return ["Several Models"];
  const [[major, versions]] = found;
  return [major, [...versions].sort((x, y) => y.length - x.length)[0]];
}

function subgroupByWords(item, category) {
  const rules = (CATEGORY_RULES.find(rule => rule.name === category)?.groups || []).filter(({ name }) => name !== "*");
  const crumbs = typeOf(item)?.slice(1).reverse().join(" | ");
  return remember(item.title, `in ${category} ${crumbs || ""}`, parts => bestOf(rules, group =>
    2 * scoreWords(group.words, parts, true) + (crumbs ? scoreWords(group.words, readTitle(crumbs), true) : 0)));
}

const VAGUE_NAME = /^(?:(?:baby|toddler|girls?|boys?|men|women|unisex|kids?|children|infant|newborn|adults?)(?:['\u2019]?s)?(?:\s*(?:&|and|,)?\s*)?)+(?:products?|clothing|fashion)?$|^(?:accessories|clothing|accessories & supplies|products|supplies|other|more|general|categories|departments?|specialty|novelty(?: & more)?|parts|equipment|all .*|subjects|shops?)$/i;

const ANY_SUBGROUP = CATEGORY_RULES.flatMap(rule => rule.groups).filter(({ name }) => name !== "*" && !VAGUE_NAME.test(name));

function subgroupByAmazon(item, category) {
  const crumbs = typeOf(item);
  if (!crumbs) return null;
  const known = new Set([category, crumbs[0], ...Object.keys(CATEGORIES)].map(singular));
  const name = crumbs.slice(1).reverse().map(crumb => crumb.replaceAll(">", "").trim())
    .find(crumb => !VAGUE_NAME.test(crumb) && !known.has(singular(crumb)));
  if (!name) return null;
  const parts = readTitle(name);
  return bestOf(ANY_SUBGROUP, group => group.words.some(word => !word.general && word.last.test(parts.product)) ? 1 : 0) || name.slice(0, 40);
}

function subgroupByProduct(item, category) {
  return remember(item.title, `borrowed for ${category}`, ({ product }) =>
    bestOf(ANY_SUBGROUP, group => Math.max(0, ...group.words.map(word => word.general || !word.last.test(product) ? 0 : word.sure ? 2 : 1))));
}

const WEARABLE = new Set([
  "Baby > Clothing", "Baby > Shoes", "Baby > Hats and Accessories", "Fashion > Tops", "Fashion > Bottoms", "Fashion > Dresses",
  "Fashion > Outerwear", "Fashion > Shoes", "Fashion > Sleepwear", "Fashion > Swimwear", "Fashion > Bras and Lingerie", "Fashion > Costumes and Renaissance"
]);

function genderOf(title, category) {
  const read = text => ({
    women: /\b(?:wom[ae]n|ladies|juniors)(?:'?s)?\b/i.test(text),
    men: /\bm[ae]n(?:'?s)?\b/i.test(text),
    girls: /\bgirls?(?:'s)?\b/i.test(text),
    boys: /\bboys?(?:'s)?\b/i.test(text),
    kids: /\b(?:kids?|toddlers?|child(?:ren)?|youth)(?:'s)?\b/i.test(text)
  });
  const { title: plain, head } = readTitle(title);
  for (const found of [read(head), read(plain)]) {
    if (category !== "Baby" && (found.women || found.men)) return found.women && found.men ? "Unisex" : found.women ? "Women" : "Men";
    if (found.girls !== found.boys) return found.girls ? "Girls" : "Boys";
    if (category !== "Baby" && (found.girls || found.kids)) return "Kids";
  }
  return "Unisex";
}

const LETTER_SIZES = { "xx-small": "XXS", "x-small": "XS", "small": "S", "medium": "M", "large": "L", "x-large": "XL", "xx-large": "XXL", "3x-large": "3XL", "xxxl": "3XL", "2xl": "XXL" };
const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL", "6XL"];

function sizeOf(title, subgroup) {
  const text = readTitle(title).title;
  const main = text.split(" | ")[0].trim();
  const months = text.match(/\b(\d{1,2})(?:\s*(?:-|to)\s*(\d{1,2}))?\s*(?:months?|mos?|m(?!\s*US\b))\b/i);
  if (months) return `${months[1]}${months[2] ? "-" + months[2] : ""} Months`;
  const toddler = text.match(/\b(\d{1,2})T?\s*-\s*(\d{1,2})T\b/) || text.match(/\b(\d{1,2})T\b/);
  if (toddler) return toddler[2] ? `${toddler[1]}T-${toddler[2]}T` : `${toddler[1]}T`;
  if (subgroup === "Bras and Lingerie") {
    const bra = text.match(/\b([2-5]\d)\s?([A-K]{1,4})\b/);
    if (bra) return bra[1] + bra[2];
  }
  if (subgroup === "Shoes") {
    const shoe = text.match(/\b(?:size\s*)?(\d{1,2}(?:\.5)?(?:-\d{1,2})?)\s*[A-Z]{0,2}\s*US\b/i) || text.match(/\bsize\s*(\d{1,2}(?:\.5)?(?:-\d{1,2})?)\b/i);
    if (shoe) return `Size ${shoe[1]}`;
  }
  for (const part of [main, text]) {
    const letters = [...part.matchAll(/(?<=^|[\s,(\/-])(XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL)(?=$|[\s),\/])/g)].at(-1)?.[1];
    if (letters) return LETTER_SIZES[letters.toLowerCase()] || letters;
    const word = [...part.matchAll(/\b((?:XX?-|3X-)?(?:Small|Large)|Medium)\b/g)].at(-1)?.[1];
    if (word) return LETTER_SIZES[word.toLowerCase()];
  }
  const number = !/\b(?:colou?r|pack|style|pcs)\s*\d+\)?$/i.test(main) && main.match(/(?:\bsize\s*|[\s,])(\d{1,2}(?:\.5)?)\)?$/i);
  if (number) return `Size ${number[1]}`;
  if (/\b(?:one|free) size\b/i.test(text)) return "One Size";
  return /\bplus size\b/i.test(text) ? "Plus Size" : null;
}

function sizeRank(name) {
  const size = name.split(", ").at(-1);
  const number = parseFloat(size.match(/\d+(?:\.\d+)?/)?.[0]);
  if (/Months$/.test(size)) return number + parseFloat(size.match(/-(\d+)/)?.[1] || number) / 100;
  if (/^\d+T/.test(size)) return 100 + number;
  const letter = SIZE_ORDER.indexOf(size);
  if (letter >= 0) return 200 + letter;
  return /^Size \d/.test(size) ? 300 + number : null;
}

const MIN_SPLIT = 2;

function sizeIn(item, category, subgroup) {
  if (!WEARABLE.has(`${category} > ${subgroup}`)) return "";
  return remember(item.title, `size in ${subgroup}`, () => sizeOf(item.title, subgroup) || "");
}

function placeBySize(group, paths, category, subgroup) {
  const typed = subgroup === "Bras and Lingerie" || subgroup === "Costumes and Renaissance";
  const split = group.some(item => paths.get(item).length > 2);
  if (!typed) {
    for (const item of group) paths.get(item).push(remember(item.title, `gender in ${category}`, () => genderOf(item.title, category)));
  }
  const nameOf = item => {
    const size = sizeIn(item, category, subgroup);
    return size && subgroup === "Costumes and Renaissance" ? `${genderOf(item.title, category)}, ${size}` : size;
  };
  for (const list of groupBy(group, item => paths.get(item).join(" > ")).values()) {
    if (typed && split && paths.get(list[0]).length < 3) continue;
    for (const [name, same] of groupBy(list, nameOf)) {
      if (same.length >= MIN_SPLIT && same.length < list.length) same.forEach(item => paths.get(item).push(name));
    }
  }
}

function placeItems(items) {
  const paths = new Map();
  for (const item of items) {
    const chosen = item.category?.split(">").map(s => s.trim()).filter(Boolean).slice(0, 4);
    paths.set(item, chosen?.length ? chosen : [classifyProduct(item)]);
  }

  for (const [category, members] of groupBy(items, item => paths.get(item)[0])) {
    if (category === "Uncategorized" || (!CATEGORIES[category] && members.every(item => item.category))) continue;
    const isLoose = item => paths.get(item).length === 1;

    for (const item of members.filter(isLoose)) {
      const name = (category === "Phones" && phoneModel(item.title)) || subgroupByWords(item, category) || subgroupByAmazon(item, category) ||
        (!REST_GROUP[category] && subgroupByProduct(item, category));
      if (name) paths.set(item, [category].concat(name));
    }
    if (!REST_GROUP[category]) {
      for (const group of groupBy(members.filter(isLoose), item => singular(readTitle(item.title).noun)).values()) {
        if (group.length < MIN_FOUND_GROUP) continue;
        const name = foundGroupName(group);
        group.forEach(item => paths.set(item, [category, name]));
      }
    }
    for (const item of members.filter(isLoose)) {
      paths.set(item, [category, REST_GROUP[category] || `Other ${category}`]);
    }

    const bySubgroup = groupBy(members.filter(item => paths.get(item).length === 2), item => paths.get(item)[1]);
    for (const [subgroup, group] of bySubgroup) {
      const wearable = WEARABLE.has(`${category} > ${subgroup}`);
      const place = KIND_RULES[`${category} > ${subgroup}`] ? `${category} > ${subgroup}` : category;
      const rules = KIND_RULES[place];
      const free = group.filter(item => !item.category);
      if (wearable && (!rules || place === category || group.length < SPLIT_SUBGROUP_AT)) {
        placeBySize(free, paths, category, subgroup);
        continue;
      }
      if (!rules || group.length < SPLIT_SUBGROUP_AT) continue;
      const kinds = groupBy(group, ({ title }) => remember(title, `kind of ${place}`, parts =>
        bestOf(rules, kind => scoreWords(kind.words, parts, true))) || KINDS[place]["*"] || `More ${subgroup}`);
      if (kinds.size < 2) continue;
      for (const [kind, list] of kinds) {
        if (list.length >= MIN_SPLIT) list.forEach(item => paths.set(item, [category, subgroup, kind]));
      }
      if (wearable) placeBySize(free, paths, category, subgroup);
    }
  }
  return paths;
}
