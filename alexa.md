pasos para añadir alexa a mi app

1.0 creamos nuestra api para alexa:
   1.1 creamos carpeta api/alexa/route.ts

 2.0 instalamos  las librerias necesarias para alexa
    npm install ask-sdk-core ask-sdk-model.

 3.0 en el archivo de la api , vamos a importar los tipos .    
    3.1 creamos la funcion POST para recibir el json de alexa que enviaremos a una funcion en lib/alexa.ts
    y devolveremos a alexa la respuestade esta funcion.

  4.0 creamos el archivo lib/alexa.ts donde gestionaremos todas las peticiones de alexa.  
  git add .
  git commit -m "algo"
  git push