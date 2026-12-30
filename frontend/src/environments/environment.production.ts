// Entorno de producción: las peticiones van relativas al mismo host
// (https://192.168.56.10/...), y es Nginx (vm-gateway) quien hace de reverse
// proxy hacia cada microservicio en vm-backend según el prefijo de ruta
// (ver gateway/nginx/neobanco.conf).
export const environment = {
  production: true,
  authApiUrl: '/api',
  cuentasApiUrl: '/api/cuentas',
  transaccionesApiUrl: '/api/transacciones',
};
