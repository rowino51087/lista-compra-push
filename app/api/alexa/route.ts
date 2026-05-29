import { NextRequest, NextResponse } from 'next/server'
import type {RequestEnvelope} from 'ask-sdk-model'
import { alexaSkill } from '@/lib/alexa';


export const runtine = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const datosAlexa = (await req.json()) as RequestEnvelope
    const respuesta =await alexaSkill.invoke(datosAlexa)
   
    return NextResponse.json(respuesta);
  
    

  
  } catch (error) {
 return NextResponse.json({ error: 'Error del servidor' }, { status: 500 })
  }
}

