# My Notes

App web de notas con inicio de sesión de Google y guardado en la nube (Firebase).

## Tipos de nota

- **Texto**: notas con títulos, listas y botón para copiar.
- **Lista reutilizable**: lista de compras o checklist con cantidades, que se puede restaurar.
- **Colección de enlaces**: webs con imagen, nombre y descripción.
- **Tareas**: tareas del día con colores de urgencia.

## Mis dispositivos

En el menú de tu foto, **Mis dispositivos** muestra dónde tienes la sesión abierta.
Si pierdes un dispositivo, pulsa **Cerrar sesión** en él: la app se cierra sola en ese
dispositivo en cuanto tenga internet.

Para que no puedan volver a entrar, cierra también la sesión de Google en ese
dispositivo desde [google.com/devices](https://google.com/devices).

## Cómo funciona

- Sin instalación ni compilación: `index.html` carga React, htm, Lucide y Firebase desde CDN.
- Los datos se guardan en Firestore en `users/{uid}/notes` y `users/{uid}/devices`.

## Reglas de Firestore recomendadas

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

## Publicar

Se puede publicar con GitHub Pages. El dominio (por ejemplo `usuario.github.io`)
tiene que estar en **Firebase → Authentication → Settings → Authorized domains**.
