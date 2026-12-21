/** Quilômetros por casa da grade. */
export const TILE_KM = 5;
/**
 * Velocidade da caravana, em km/h. O deserto é todo de areia, então ela é a mesma em qualquer lugar.
 * Com ela, atravessar o mundo de oeste a leste leva uns 90 dias de 16 h de marcha.
 */
export const BASE_KMH = 3.6;
/** Horas para andar uma casa em linha reta. */
export const HOURS_PER_TILE = TILE_KM / BASE_KMH;
