'use client';
import { useEffect, useState } from 'react';
import {
  detectMapInteractionProfile,
  MAP_INTERACTION,
  type MapInteractionProfile,
} from '@/config/map-interaction';

/**
 * Cihazın `pointer: coarse` ve ekran boyutuna göre aktif harita etkileşim profilini döndürür.
 * Pencere boyutu veya işaretçi türü değiştiğinde otomatik güncellenir.
 */
export function useMapInteractionProfile(): MapInteractionProfile {
  const [profile, setProfile] = useState<MapInteractionProfile>(MAP_INTERACTION.desktop);

  useEffect(() => {
    const update = () => setProfile(detectMapInteractionProfile());
    update();
    const mq = window.matchMedia?.('(pointer: coarse)');
    mq?.addEventListener?.('change', update);
    window.addEventListener('resize', update);
    return () => {
      mq?.removeEventListener?.('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return profile;
}
