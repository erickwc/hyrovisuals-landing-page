/* Trabajador de las grabaciones del inicio: descarga, descomprime y decodifica cada .hvt fuera del hilo de la página,
   que así no se traba al preparar la siguiente combinación o al cambiar de tema. Lo crea loadTrace() (hyro-trace.js)
   con su misma versión (?v=), que se pasa a la importación. */
const player = import("./hyro-trace.js" + new URL(self.location.href).search);
self.onmessage = async ({ data: { id, url } }) => {
  try {
    const { fetchDecoded, transferablesOf } = await player;
    const trace = await fetchDecoded(url);
    self.postMessage({ id, trace }, transferablesOf(trace));
  } catch (error) {
    self.postMessage({ id, error: String((error && error.message) || error) });
  }
};
