// Research index. Entries gain a device definition only after their paths and controls are verified.
const groups = {
  'Мікшери':[
    ['Allen & Heath MixWizard WZ4 16:2','https://www.allen-heath.com/hardware/mixwizard-series/'],
    ['Allen & Heath SQ-5','https://www.allen-heath.com/hardware/sq/sq-5/'],
    ['Allen & Heath Qu-16','https://www.allen-heath.com/hardware/qu/qu-16/'],
    ['Soundcraft EFX12','https://www.soundcraft.com/en/products/efx12'],
    ['Mackie 1604VLZ4','https://mackie.com/en/products/mixers/vlz4-series/1604VLZ4.html'],
    ['Behringer Xenyx Q1202USB','https://www.behringer.com/en/search?query=Q1202USB'],
    ['Behringer X32 Compact','https://www.behringer.com/en/search?query=X32%20COMPACT'],
    ['Behringer X32 Producer','https://www.behringer.com/en/search?query=X32%20PRODUCER'],
    ['Midas M32R Live','https://www.midasconsoles.com/'],
    ['Yamaha DM3','https://usa.yamaha.com/products/proaudio/mixers/dm3/index.html'],
    ['RØDECaster Pro II','https://rode.com/en/interfaces-and-mixers/rodecaster-series/rodecaster-pro-ii']
  ],
  'Інтерфейси':[
    ['Focusrite Scarlett 2i2 4th Gen','https://fael-downloads-prod.focusrite.com/customer/prod/downloads/scarlett_2i2_4th_gen_user_guide-pdf-en.pdf'],
    ['Focusrite Scarlett 18i20 4th Gen','https://userguides.focusrite.com/hc/en-gb/articles/28642134240530-Introduction-to-the-Scarlett-18i20-4th-Gen'],
    ['RME Babyface Pro FS','https://rme-audio.de/babyface-pro-fs.html'],
    ['RME Fireface UFX III','https://rme-audio.de/fireface-ufx-iii.html'],
    ['Universal Audio Apollo Twin X','https://help.uaudio.com/hc/en-us'],
    ['Audient iD14 MKII','https://audient.com/products/audio-interfaces/id14/overview/']
  ],
  'ЦАП, АЦП і стейджбокси':[
    ['Behringer ADA8200','https://www.behringer.com/en/search?query=ADA8200'],
    ['Behringer S16','https://www.behringer.com/en/search?query=S16'],
    ['Behringer SD16','https://www.behringer.com/en/search?query=SD16'],
    ['Benchmark DAC3 HGC','https://benchmarkmedia.com/pages/manuals'],
    ['Topping D90SE','https://www.toppingaudio.com/'],
    ['RME ADI-2 DAC FS','https://rme-audio.de/adi-2-dac.html'],
    ['Allen & Heath DX168','https://www.allen-heath.com/hardware/everything-i-o/dx168/']
  ],
  'Підсилювачі та акустика':[
    ['QSC RMX 2450a','https://www.qscaudio.com/resources/'],
    ['QSC K12.2','https://www.qscaudio.com/products-solutions/loudspeakers/portable/powered/k2-series/k122/'],
    ['Marshall JCM800 2203','https://www.marshall.com/us/en/product/jcm800-2203-vintage-reissue-head'],
    ['Marshall 1960A','https://www.marshall.com/'],
    ['dBTechnologies Opera 12','https://www.dbtechnologies.com/'],
    ['ADAM Audio A7V','https://www.adam-audio.com/en/a-series/a7v/'],
    ['Behringer HA400','https://www.behringer.com/en/search?query=HA400'],
    ['Behringer Powerplay P2','https://www.behringer.com/en/search?query=POWERPLAY%20P2']
  ],
  'DI та комутація':[
    ['Radial ProDI','https://www.radialeng.com/wp-content/uploads/2025/03/ProDI-ProD2-Manual-WEB-02-2025.pdf'],
    ['Radial J48','https://www.radialeng.com/product/j48'],
    ['Radial ProRMP','https://www.radialeng.com/product/prormp'],
    ['ART S8','https://artproaudio.com/'],
    ['Neutrik NYS-SPP-L1','https://www.rean-connectors.com/en/product/nys-spp-l1'],
    ['Cloudlifter CL-1','https://www.cloudmicrophones.com/cloudlifter-cl-1']
  ],
  'Зовнішня обробка':[
    ['dbx 166xs','https://dbxpro.com/en-US/products/166xs'],
    ['dbx 231s','https://dbxpro.com/en-US/products/231s'],
    ['dbx DriveRack PA2','https://dbxpro.com/en-US/products/driverack-pa2'],
    ['TC Electronic M-One XL','https://www.tcelectronic.com/'],
    ['Line 6 HX Stomp','https://line6.com/support/manuals/hxstomp/'],
    ['Strymon Iridium','https://www.strymon.net/support/iridium/']
  ],
  'Мікрофони':[
    ['Shure SM7B','https://www.shure.com/en-US/docs/guide/SM7B'],
    ['Shure Beta 52A','https://www.shure.com/en-US/docs/guide/BETA52A'],
    ['AKG D112 MKII','https://www.akg.com/Microphones/Dynamic%20Microphones/D112MkII.html'],
    ['RØDE NT1 5th Generation','https://rode.com/en/microphones/studio-condenser/nt1-5th-generation'],
    ['Neumann KM 184','https://www.neumann.com/en-en/products/microphones/km-184'],
    ['Royer R-121','https://royerlabs.com/r-121/'],
    ['dbx RTA-M','https://dbxpro.com/en-US/products/rta-m'],
    ['Sennheiser e 906','https://www.sennheiser.com/en-us/catalog/products/microphones/e-906/e-906-500202']
  ],
  'Інструменти й DJ':[
    ['Fender Stratocaster','https://www.fender.com/'],
    ['Nord Stage 4','https://www.nordkeyboards.com/products/nord-stage-4/'],
    ['Korg Kronos','https://www.korg.com/us/support/'],
    ['Akai MPK Mini MK3','https://www.akaipro.com/mpk-mini-mk3'],
    ['Arturia KeyLab 49 mk3','https://www.arturia.com/products/hybrid-synths/keylab-mk3/overview'],
    ['Numark Mixtrack Pro FX','https://www.numark.com/product/mixtrack-pro-fx'],
    ['Pioneer DJM-900NXS2','https://www.pioneerdj.com/en/product/mixer/djm-900nxs2/black/overview/'],
    ['Pioneer CDJ-3000','https://www.pioneerdj.com/en/product/player/cdj-3000/black/overview/'],
    ['Roland SPD-SX PRO','https://www.roland.com/global/products/spd-sx_pro/']
  ]
};
export const catalog=Object.entries(groups).flatMap(([category,entries])=>entries.map(([name,url])=>({name,url,category})));
