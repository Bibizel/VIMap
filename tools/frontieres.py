"""Ce qui se décide à l'œil sur le poster (coordonnées en pixels du poster recadré).

Les frontières sont données par quelques points de passage seulement : l'étape 5 les relie en collant
au plus court à une autoroute ('a'), à une route ('r') ou à un cours d'eau ('e').
"""

# ---- comtés : lignes sur l'île principale, du premier point au dernier
COMTES = [
    # Lummox | Kelly : l'Interstate 297, puis la bretelle et la route de Draper Island
    ('a', [(2985, 1908), (2740, 1852), (2500, 1832), (2300, 1958), (2160, 1905), (2112, 1845), (2050, 1812), (1952, 1862)]),
    ('r', [(1952, 1862), (1925, 1872), (1890, 1862), (1856, 1868), (1800, 1942)]),
    ('a', [(1800, 1942), (1735, 2028), (1650, 2037)]),
    (None, [(1650, 2037), (1500, 2010), (1330, 2010), (1250, 2005), (0, 2000)]),
    # Lummox | Leonard : le ruisseau à l'est du Kalaga, l'Interstate 297, la 628 jusqu'à la côte
    ('e', [(2985, 1908), (3004, 1862), (2975, 1790), (2985, 1700)]),
    ('r', [(2985, 1700), (3042, 1688), (3112, 1645)]),
    ('e', [(3112, 1645), (3215, 1718), (3300, 1745)]),
    ('a', [(3300, 1745), (3350, 1757), (3440, 1732), (3530, 1714), (3548, 1690), (3640, 1535), (3657, 1500)]),
    ('e', [(3657, 1500), (3700, 1503), (3760, 1500)]),
    (None, [(3760, 1500), (5400, 1480)]),
    # Kelly | Leonard : l'US 35, en contournant Ambrosia par l'ouest
    ('a', [(2985, 1908), (3002, 2040), (3017, 2125), (3006, 2205)]),
    ('e', [(3006, 2205), (2880, 2172), (2770, 2160)]),
    ('r', [(2770, 2160), (2735, 2245), (2765, 2338), (2800, 2352), (2778, 2440), (2772, 2570), (2728, 2680), (2726, 2838)]),
    ('e', [(2726, 2838), (2800, 2890), (2900, 2932), (2978, 2952)]),
    ('a', [(2978, 2952), (2970, 3300), (2962, 3560), (2938, 3695)]),
    # Leonard | Vice-Dale : le grand canal au nord de Vice City
    ('a', [(2938, 3695), (3070, 3658)]),
    ('e', [(3070, 3658), (3130, 3682), (3330, 3632), (3530, 3490), (3690, 3395), (3800, 3290), (3900, 3165), (4060, 3118)]),
    (None, [(4060, 3118), (4120, 2960), (4250, 2925), (4420, 2905), (4640, 2905), (5400, 2870)]),
    # Kelly | Vice-Dale : l'US 35, l'Interstate 404, la 183 jusqu'à Capri
    ('a', [(2938, 3695), (2980, 3855), (3003, 3950), (2692, 3920), (2200, 3930), (2000, 3890), (1835, 3808), (1690, 3985)]),
    ('r', [(1690, 3985), (1690, 4100), (1660, 4214)]),
    # Kelly | Mariana : le ruisseau au sud de Capri
    ('e', [(1660, 4214), (1612, 4214), (1585, 4275)]),
    (None, [(1585, 4275), (1500, 4240), (1200, 4215), (0, 4400)]),
    # Vice-Dale | Mariana : l'US 82, puis la lisière d'Hamlet et le chenal
    ('a', [(1660, 4214), (1700, 4312), (1830, 4480), (1960, 4570), (2122, 4604), (2260, 4616), (2370, 4722), (2560, 4912),
           (2700, 5025), (2808, 5140)]),
    ('r', [(2808, 5140), (2812, 5205), (2806, 5310), (2850, 5405), (2960, 5432), (3040, 5500)]),
    ('e', [(3040, 5500), (3080, 5565), (3052, 5660), (3030, 5790), (2930, 5890), (2885, 5970)]),
    (None, [(2885, 5970), (2870, 6100), (2870, 7600)]),
]
GRAINES_COMTES = {'lummox': (2672, 1300), 'kelly': (2300, 2925), 'leonard': (3840, 2700), 'vicedale': (3600, 4100),
                  'mariana': (2350, 5150)}
# Les îles vont d'un bloc au comté de l'enveloppe qui les contient le mieux
ENVELOPPES_COMTES = {
    'lummox': [(0, 0), (5379, 0), (5379, 1450), (3780, 1450), (2000, 1900), (1420, 1985), (1100, 2010), (0, 2010)],
    'kelly': [(0, 2010), (1100, 2010), (1420, 1985), (2000, 1900), (2900, 2900), (2000, 4000), (1500, 4235), (1200, 4215), (0, 4400)],
    'leonard': [(3780, 1450), (5379, 1450), (5379, 2880), (4640, 2900), (4250, 2930), (4100, 3000), (3300, 3400), (2900, 2900)],
    'vicedale': [(4100, 3000), (4250, 2930), (4640, 2900), (5379, 2880), (5379, 5180), (4100, 5230), (3880, 5290), (3640, 5480),
                 (3200, 5600), (3000, 5650), (2900, 5000), (2000, 4200), (3300, 3400)],
    'mariana': [(0, 4400), (1200, 4215), (1500, 4235), (2000, 4200), (2900, 5000), (2900, 5650), (2885, 5990), (2800, 6200),
                (2400, 6170), (1900, 6060), (1400, 5960), (0, 5960)],
    'keys': [(0, 5960), (1400, 5960), (1900, 6060), (2400, 6170), (2800, 6200), (2885, 5990), (2950, 5660), (3200, 5600),
             (3640, 5480), (3880, 5290), (4100, 5230), (5379, 5180), (5379, 7503), (0, 7503)],
}

# ---- parcs et sites naturels : boucles fermées
PARCS = {
    'kalaga': [('a', [(2125, 1870), (2300, 1958), (2500, 1832), (2740, 1852), (2985, 1908)]),
               ('e', [(2985, 1908), (3004, 1862), (2975, 1790), (2985, 1700)]),
               (None, [(2985, 1700), (2975, 1590), (2930, 1490), (2780, 1440), (2560, 1405), (2350, 1395), (2170, 1430)]),
               ('a', [(2170, 1420), (2150, 1600), (2118, 1780), (2125, 1870)])],
    'barebone': [('a', [(3745, 1792), (3838, 1890), (3961, 2104), (3990, 2170)]),
                 (None, [(3990, 2170), (4150, 2170), (4220, 1900), (4080, 1680), (3900, 1690)]),
                 ('r', [(3900, 1690), (3860, 1770), (3745, 1792)])],
    'manifest': [('a', [(1935, 2142), (2060, 2118), (2150, 2098), (2200, 2030), (2290, 2003)]),
                 ('r', [(2290, 2003), (2310, 2100), (2330, 2230), (2300, 2322)]),
                 ('e', [(2300, 2322), (2200, 2352), (2010, 2325), (1950, 2272), (1870, 2232)]),
                 ('a', [(1870, 2232), (1935, 2142)])],
}

# ---- enveloppes larges où terre sauvage et eau mêlées comptent comme du marais : (enveloppe, maille, marge)
ZONES_MARAIS = [
    ([(1560, 4380), (1720, 4360), (1900, 4560), (2250, 4680), (2500, 4880), (2700, 5050), (2830, 5180), (2810, 5300),
      (2850, 5420), (2960, 5480), (3080, 5530), (3060, 5650), (2990, 5850), (2900, 6010), (2700, 6080), (2550, 6050),
      (2450, 5900), (2200, 5750), (2100, 5550), (1900, 5250), (1650, 5000), (1560, 4700)], 21, 21),
    ([(2080, 3640), (2230, 3420), (2360, 3330), (2520, 3260), (2800, 3260), (2940, 3400), (2940, 3760), (2700, 3770),
      (2450, 3740), (2200, 3730)], 19, 9),
]
# Chenaux trop étroits pour être vus comme la mer sans un coup de pouce
BRAS_DE_MER = [(3950, 4330), (4480, 3000), (4060, 4400), (4300, 3440), (4150, 3000), (4600, 4356), (3750, 4950), (4050, 3950),
               (4180, 2560), (4120, 2250), (3600, 5150), (1550, 2250), (1265, 2518), (3560, 5560), (3250, 5900),
               (2880, 960), (3043, 953), (3250, 1030), (3420, 1090), (3560, 1130), (3330, 880), (4240, 2840), (4020, 3060),
               (4300, 4660), (1480, 2760), (1690, 4500), (1700, 4800), (1880, 5180), (1560, 4290)]
# Le massif du mont Kalaga
MASSIF = [(2060, 1340), (3000, 1340), (3000, 1880), (2060, 1960)]

# ---- lieux précis : forme de l'enceinte
#   ('sol', matière, x, y)   la tache de cette matière à cet endroit
#   ('boucle', [...])        contour suivi le long des routes
#   ('ilot', x, y, r[, matière])  les pâtés de maisons autour du point, sur r pixels environ, sans franchir
#                                 les grands axes (ni sortir de cette matière)
#   ('ile', x, y)            toute l'île
LIEUX = {
    'vcia': ('boucle', [('r', [(2668, 3985), (2900, 3975), (3210, 3995), (3330, 4060), (3420, 4170), (3470, 4330)]),
                        ('r', [(3470, 4330), (3440, 4470), (3420, 4600)]),
                        ('e', [(3190, 4640), (2960, 4545), (2820, 4470), (2700, 4330)]),
                        ('r', [(2655, 4250), (2655, 4100), (2668, 3985)])]),
    'milezero': ('sol', 'urbain', 1400, 6620),
    'henryedwards': ('ilot', 1880, 4960, 130),
    'wildhogairfield': ('ilot', 1330, 2760, 120),
    'stateprison': ('ilot', 2125, 3380, 120),
    'hamletprison': ('ilot', 2983, 5100, 120),
    'gellhornraceway': ('ilot', 1480, 3270, 260),
    'ambrosiaraceway': ('ilot', 2935, 2290, 90),
    'boonespeedway': ('ilot', 2930, 5320, 100, 'urbain'),
    'thrillbilly': ('ilot', 2560, 2260, 200),
    'mounthailes': ('sol', 'golf', 3620, 1960),
    'leaflinks_golf': ('sol', 'golf', 4290, 3060),
    'alliedcrystal': ('ilot', 2945, 2790, 170, 'urbain'),
    'quarry': ('sol', 'olive', 2300, 4400),
    'datacenter': ('ilot', 2440, 4660, 110),
    'powerstation': ('sol', 'urbain', 3440, 5420),
    'goldmine': ('sol', 'cultive', 2600, 1100),
    'port': ('ile', 4453, 4150),
    'howedairy': ('ilot', 2321, 2770, 140),
    'tucker': ('ilot', 2534, 2830, 150),
    'scrumpy': ('boucle', [('r', [(1735, 2035), (1722, 2100), (1757, 2170), (1850, 2195), (1932, 2142), (1900, 2075), (1856, 2022)]),
                          (None, [(1856, 2022), (1800, 2002), (1735, 2035)])]),
    'rodeo': ('ilot', 2853, 2414, 100),
    'chateau': ('ilot', 3458, 2800, 140),
    'tallalokoresort': ('ilot', 3270, 1320, 120),
    'oceanarium': ('ilot', 4061, 4600, 110),
    'courtland': ('ilot', 3930, 4790, 110),
    'saharaarena': ('ilot', 3960, 3850, 70),
    'flam': ('ilot', 3960, 3790, 60),
    'fleecafield': ('ilot', 3462, 3650, 100),
    'evergreenmall': ('ilot', 3957, 2510, 120, 'urbain'),
    'fleamarket': ('ilot', 2996, 3750, 90),
    'rvpark': ('ilot', 2521, 5150, 110),
    'peacockestates': ('ilot', 3620, 5000, 140),
}

# ---- hameaux sans tissu urbain : le terrain autour de l'étiquette, sur r pixels, borné par les grands axes, les rivières
# et la limite du comté
HAMEAUX = {'frogswater': 330, 'emeraldsprings': 300, 'moreau': 270, 'bonanza': 270, 'grayson': 270, 'bigpine': 330,
           'bluegrass': 330, 'vinewoodbeach': 260, 'gellhorn': 380, 'millport': 300, 'southvicedale': 300}
ANCRES = {'millport': (3680, 1650), 'bigpine': (2060, 4680)}  # quand l'étiquette est à cheval sur une limite

# ---- baies : rayon d'influence autour de l'étiquette
BAIES_RAYON = {'leonidabay': 620, 'vicebay': 620, 'draperbay': 560, 'borrachero': 620, 'caprisound': 620, 'okchiloha': 560,
               'partridge': 480, 'sanmalo': 520, 'millportbasin': 420, 'bobcatbight': 480, 'tolabay': 420, 'wetmanbay': 330,
               'gambitbay': 420, 'peregrinebay': 330, 'catalanbay': 480, 'moreauriver': 560}

# Une baie sans nom sur le poster, entre Vice City et Vice Beach
EN_PLUS = [('vicebay', 'Baie de Vice City', 'water', (4180, 3700), {})]

# ---- centres-villes : à Vice City, les quatre quartiers les plus densément bâtis du poster ; ailleurs, les pâtés de
# maisons autour du point le plus dense
CENTRES = ('downtown', 'tequesta', 'oceanbeach', 'vicebeach')
BOURGS = {'portgellhorn': 200, 'ambrosia': 190, 'capri': 190, 'hamlet': 190, 'belville': 150, 'waningsands': 160, 'keylento': 170,
          'draper': 170, 'watsonbay': 130, 'southwind': 110}
# Zones d'activité sans nom sur le poster : le port de Millport
ACTIVITE = [('sol', 'urbain', 3800, 1650), ('sol', 'urbain', 3700, 1440)]
