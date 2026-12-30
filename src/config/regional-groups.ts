/**
 * Yapılandırılabilir bölgesel otobüs grupları.
 * Gelecekte başka mahalleler ve ilçeler için yeni hızlı erişim sekmeleri
 * bu listeye eklenerek aynı altyapı üzerinden yönetilebilir.
 */
export interface RegionalBusGroup {
  id: string;
  label: string;
  regionId: string;
  vehiclesApiUrl: string;
  /** Hızlı erişim çubuğunda kalıcı (silinemez) sekme olarak sabitlenir. */
  pinned: boolean;
  /** Uygulama ilk açıldığında varsayılan seçili sekme. */
  defaultActive?: boolean;
  /** Bu modda otobüs güzergâh çizgileri gösterilmez (yalnızca canlı araç konumları). */
  hideRoutePolylines: boolean;
}

export const REGIONAL_BUS_GROUPS: readonly RegionalBusGroup[] = [
  {
    id: 'kirazpinar-buses',
    label: 'Kirazpınar Otobüsleri',
    regionId: 'kirazpinar',
    vehiclesApiUrl: '/api/routes/vehicles?scope=kirazpinar',
    pinned: true,
    defaultActive: true,
    hideRoutePolylines: true,
  },
] as const;

export const DEFAULT_REGIONAL_BUS_GROUP =
  REGIONAL_BUS_GROUPS.find((g) => g.defaultActive) ?? REGIONAL_BUS_GROUPS[0];
