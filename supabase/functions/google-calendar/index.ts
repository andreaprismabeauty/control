import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const body = await req.json()
    const record = body.record
    
    // Formateo de fechas
    const startDateTime = `${record.fecha}T${record.hora_inicio}`
    const endDateTime = `${record.fecha}T${record.hora_fin}`

    const GOOGLE_EMAIL = Deno.env.get('G_EMAIL')
    const GOOGLE_PRIVATE_KEY = Deno.env.get('G_PRIVATE_KEY')?.replace(/\\n/g, '\n')
    const CALENDAR_ID = Deno.env.get('G_CALENDAR_ID')

    const event = {
      'summary': `✨ Cita Prisma: ${record.nombre}`,
      'description': `Servicio: ${record.servicio}`,
      'start': { 'dateTime': startDateTime, 'timeZone': 'America/Caracas' },
      'end': { 'dateTime': endDateTime, 'timeZone': 'America/Caracas' },
      // REGLA DE ORO: Si useDefault es false, DEBE llevar overrides
      'reminders': {
        'useDefault': false,
        'overrides': [
          { 'method': 'popup', 'minutes': 60 },  // 1 hora antes
          { 'method': 'popup', 'minutes': 180 }, // 3 horas antes
          { 'method': 'popup', 'minutes': 360 }  // 6 horas antes
        ]
      }
    }

    const token = await getGoogleToken(GOOGLE_EMAIL, GOOGLE_PRIVATE_KEY)
    
    // IMPORTANTE: Añadimos ?conferenceDataVersion=1 por si acaso, aunque no usemos Meet
    const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${CALENDAR_ID}/events?sendUpdates=all`, {
      method: 'POST',
      headers: { 
        'Authorization': `Bearer ${token}`, 
        'Content-Type': 'application/json' 
      },
      body: JSON.stringify(event)
    })

    const result = await response.json()
    return new Response(JSON.stringify(result), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: corsHeaders })
  }
})

// --- FUNCIONES DE FIRMA (NO TOCAR, YA FUNCIONAN) ---
async function getGoogleToken(email: string, key: string) {
  const header = btoa(JSON.stringify({ alg: "RS256", typ: "JWT" }))
  const now = Math.floor(Date.now() / 1000)
  const claim = btoa(JSON.stringify({ iss: email, scope: "https://www.googleapis.com/auth/calendar", aud: "https://oauth2.googleapis.com/token", exp: now + 3600, iat: now }))
  const unsignedToken = `${header}.${claim}`
  const signature = await signRS256(unsignedToken, key)
  const jwt = `${unsignedToken}.${signature}`
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) })
  const data = await response.json()
  return data.access_token
}

async function signRS256(str: string, key: string) {
  const pemHeader = "-----BEGIN PRIVATE KEY-----"; const pemFooter = "-----END PRIVATE KEY-----";
  const pemContents = key.substring(pemHeader.length, key.length - pemFooter.length).replace(/\s/g, "");
  const binaryKey = Uint8Array.from(atob(pemContents), c => c.charCodeAt(0));
  const cryptoKey = await crypto.subtle.importKey("pkcs8", binaryKey, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cryptoKey, new TextEncoder().encode(str));
  return btoa(String.fromCharCode(...new Uint8Array(signature))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}