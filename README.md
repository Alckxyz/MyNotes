# My Notes

App web de notas con inicio de sesión de Google y guardado en la nube (Firebase).

## Tipos de nota

- **Texto**: notas con títulos, listas y botón para copiar.
- **Lista reutilizable**: lista de compras o checklist con cantidades, que se puede restaurar.
- **Colección de enlaces**: webs con imagen, nombre y descripción.
- **Tareas**: tareas del día con colores de urgencia.

## Contraseña y cifrado

- Las notas se guardan **cifradas** en Firebase: sin la contraseña no se pueden leer.
- La contraseña solo se pide al entrar desde un **navegador nuevo**. Después ese navegador
  queda como "de confianza" y abre directo.
- **Cambiar contraseña** (menú de tu foto) funciona desde cualquier dispositivo abierto,
  sin necesitar la contraseña anterior.
- Si olvidas la contraseña y no tienes ningún dispositivo abierto, las notas no se pueden
  recuperar. La opción "Olvidé mi contraseña" borra todo para empezar de cero.

## Mis dispositivos

En el menú de tu foto, **Mis dispositivos** muestra los navegadores de confianza.
Si pierdes un dispositivo, pulsa **Cerrar sesión** en él: la app se cierra sola en ese
dispositivo en cuanto tenga internet y, para volver a entrar, pedirá la contraseña.

## Cómo funciona

- Sin instalación ni compilación: `index.html` carga React, htm, Lucide y Firebase desde CDN.
- Los datos se guardan en Firestore en `users/{uid}/notes`, `users/{uid}/devices` y `users/{uid}/security`.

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
