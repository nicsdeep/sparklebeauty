// Kenya's 47 counties, for the checkout address (UX doctrine §22: a searchable list, not free text).
// `towns` are well-known towns in each county, so typing "Eldoret" or "Thika" finds the county.

export const KENYA_COUNTIES: { name: string; towns?: string }[] = [
  { name: "Baringo", towns: "Kabarnet, Eldama Ravine" }, { name: "Bomet" }, { name: "Bungoma", towns: "Webuye, Kimilili" },
  { name: "Busia", towns: "Malaba" }, { name: "Elgeyo-Marakwet", towns: "Iten" }, { name: "Embu" },
  { name: "Garissa" }, { name: "Homa Bay" }, { name: "Isiolo" }, { name: "Kajiado", towns: "Kitengela, Ngong, Ongata Rongai, Kiserian" },
  { name: "Kakamega", towns: "Mumias" }, { name: "Kericho", towns: "Litein" }, { name: "Kiambu", towns: "Thika, Ruiru, Juja, Kikuyu, Limuru" },
  { name: "Kilifi", towns: "Malindi, Watamu, Mtwapa" }, { name: "Kirinyaga", towns: "Kerugoya, Kutus" }, { name: "Kisii" },
  { name: "Kisumu" }, { name: "Kitui" }, { name: "Kwale", towns: "Diani, Ukunda" }, { name: "Laikipia", towns: "Nanyuki, Nyahururu" },
  { name: "Lamu" }, { name: "Machakos", towns: "Athi River, Mlolongo, Syokimau" }, { name: "Makueni", towns: "Wote, Emali" },
  { name: "Mandera" }, { name: "Marsabit" }, { name: "Meru" }, { name: "Migori", towns: "Rongo, Awendo" }, { name: "Mombasa" },
  { name: "Murang'a", towns: "Kenol, Kangema" }, { name: "Nairobi" }, { name: "Nakuru", towns: "Naivasha, Gilgil, Molo" },
  { name: "Nandi", towns: "Kapsabet" }, { name: "Narok" }, { name: "Nyamira" }, { name: "Nyandarua", towns: "Ol Kalou" },
  { name: "Nyeri", towns: "Karatina, Othaya" }, { name: "Samburu", towns: "Maralal" }, { name: "Siaya", towns: "Bondo" },
  { name: "Taita-Taveta", towns: "Voi, Wundanyi" }, { name: "Tana River", towns: "Hola" }, { name: "Tharaka-Nithi", towns: "Chuka" },
  { name: "Trans Nzoia", towns: "Kitale" }, { name: "Turkana", towns: "Lodwar" }, { name: "Uasin Gishu", towns: "Eldoret" },
  { name: "Vihiga", towns: "Mbale" }, { name: "Wajir" }, { name: "West Pokot", towns: "Kapenguria" },
];

/** The county's name as listed, or "" when the text isn't one of the 47 (e.g. a town saved as a county). */
export function knownCounty(text: string | null | undefined) {
  const t = text?.trim().toLowerCase();
  return KENYA_COUNTIES.find((c) => c.name.toLowerCase() === t)?.name ?? "";
}
