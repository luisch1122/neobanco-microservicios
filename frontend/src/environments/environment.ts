// Entorno de desarrollo: apunta directo a cada microservicio en localhost,
// sin pasar por el API Gateway (Nginx), ya que en local cada uno expone su
// propio puerto (8081/8082/8083) y tiene CORS habilitado para localhost:4200.
export const environment = {
  production: false,
  authApiUrl: 'http://localhost:8081',
  cuentasApiUrl: 'http://localhost:8082',
  transaccionesApiUrl: 'http://localhost:8083',
};
