import {
  SkillBuilders,
  getIntentName,
  getRequestType,
} from "ask-sdk-core";

import type { RequestHandler, ErrorHandler as AlexErrorHandler} from 'ask-sdk-core'

const LaunchRequestHandler: RequestHandler = {
  canHandle(input) {
    return getRequestType(input.requestEnvelope) === "LaunchRequest";
  },
  handle(input) {
    return input.responseBuilder
      .speak(
        "Hola, puedo añadir articulos a tu lista de la compra. Dime que articulo quieres añadir",
      )
      .reprompt("Di que articulo quieres añadir")
      .getResponse();
  },
};

const HelpIntentHandler: RequestHandler = {
  canHandle(input) {
    return (
      getRequestType(input.requestEnvelope) === "IntentRequest" &&
      getIntentName(input.requestEnvelope) === "AMAZON.HelpIntent"
    );
  },
  handle(input) {
    return input.responseBuilder
      .speak(
        "Puedes decirme: añade leche o añade agua, puedes preguntarme: ¿que tengo en la tienda mercadona?",
      )
      .reprompt("¿que quieres hacer?")
      .getResponse();
  },
};
const CancelAndStopIntentHandler: RequestHandler = {
  canHandle(input) {
    return (
      getRequestType(input.requestEnvelope) === "IntentRequest" &&
      (getIntentName(input.requestEnvelope) === "AMAZON.CancelIntent" ||
        getIntentName(input.requestEnvelope) === "AMAZON.StopIntent")
    );
  },
  handle(input) {
    return input.responseBuilder
      .speak("Hasta luego")
      .withShouldEndSession(true)
      .getResponse();
  },
};
const ErrorHandler : AlexErrorHandler = {
  canHandle() {
    return true
  },
  handle(input) {
    return input.responseBuilder
      .speak("Error en la Skill de Alexa")
      
      .getResponse();
  },
}

export const alexSkill = SkillBuilders.custom()
.addRequestHandlers(
    LaunchRequestHandler,
    HelpIntentHandler,
    CancelAndStopIntentHandler
)
.addErrorHandlers(ErrorHandler)
.create()