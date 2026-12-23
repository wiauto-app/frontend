/**
 * Abre el marcador. Debe llamarse de forma síncrona dentro del gesto del
 * usuario: iOS puede ignorar un `tel:` lanzado después de un `await`.
 */
export const openPhoneDialer = (telHref: string): void => {
  window.location.href = telHref;
};
