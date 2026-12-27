import GlassDock, { glassAvailable, type DockState } from './GlassDock'
import { useEffect, useRef, useState } from 'react'
import { Alert, BackHandler, Linking, Platform, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { WebView } from 'react-native-webview'
import { File, Paths } from 'expo-file-system'
import { shareAsync } from 'expo-sharing'

const {html} = require('../planner.json') as {html:string}
const server = process.env.EXPO_PUBLIC_WORKSPACE_ORIGIN
const origin = server ? new URL(server).origin : 'https://wishlist.invalid'
if (!origin.startsWith('https://')) throw Error('Workspace requires HTTPS')

async function share(text:string, calendar:boolean) {
  const file = new File(Paths.cache, calendar ? 'wishlist.ics' : 'wishlist.json')
  try {
    file.write(text)
    await shareAsync(file.uri, {mimeType:calendar ? 'text/calendar' : 'application/json',
      UTI:calendar ? 'com.apple.ical.ics' : 'public.json'})
  } finally {
    if (file.exists) file.delete()
  }
}

export default function Planner() {
  const [session,setSession] = useState({demo:false,version:0})
  return <Screen key={session.version} demo={session.demo}
    restart={demo => setSession(previous=>({demo,version:previous.version+1}))}/>
}

function Screen({demo,restart}:{demo:boolean;restart:(demo:boolean)=>void}) {
  const [dock,setDock]=useState<DockState>()
  const [chrome,setChrome] = useState({ready:false,bg:'#faf7f0',lang:'de',detail:false,modal:false})
  const web = useRef<WebView<object>>(null)
  const [source] = useState(() => {
    const launch = {view:'dashboard',glass:glassAvailable,demo,online:!!server}
    const json = JSON.stringify(launch).replace(/</g,'\\u003c')
    return {html:html.replace('<meta charset="utf-8">', () =>
      '<meta charset="utf-8"><script>window.wishlistLaunch='+json+'</script>'), baseUrl:origin+'/'}
  })

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!chrome.detail && !chrome.modal) return false
      web.current?.injectJavaScript("window.dispatchEvent(new Event('planner-back'));true")
      return true
    })
    return () => sub.remove()
  },[chrome.detail,chrome.modal])

  function receive(raw:string) {
    const msg = JSON.parse(raw)
    switch (msg.type) {
      case 'dock':
        setDock(msg)
        break
      case 'chrome':
        setChrome(msg)
        break
      case 'navigate':
        router.setParams({section:msg.view})
        break
      case 'restart':
        restart(!!msg.demo)
        break
      case 'invitation': {
        const phone=String(msg.phone).replace(/[^+0-9]/g,'')
        const text=encodeURIComponent(msg.text)
        const url=msg.channel==='sms'
          ? 'sms:'+phone+(Platform.OS==='ios'?'&':'?')+'body='+text
          : 'whatsapp://send?'+(phone.startsWith('+')?'phone='+phone.slice(1)+'&':'')+'text='+text
        void Linking.openURL(url).catch(()=>Alert.alert(chrome.lang==='de'?'App nicht verfügbar. Bitte kopiere den Link.':'App unavailable. Please copy the link.'))
        break
      }
      case 'share':
        void share(msg.text,msg.format === 'ics').then(() => {
          if (msg.reset) web.current?.injectJavaScript("window.dispatchEvent(new Event('backup-returned'));true")
        }).catch(() =>
          Alert.alert(chrome.lang === 'de' ? 'Export fehlgeschlagen' : 'Export failed'))
    }
  }

  return <SafeAreaView style={{flex:1,backgroundColor:chrome.bg}}
    edges={['left','right','top','bottom']}>
    <View style={{flex:1}}>
    <WebView<object> ref={web} source={source} style={{backgroundColor:chrome.bg}}
      decelerationRate="normal"
      originWhitelist={['*']} onMessage={event => receive(event.nativeEvent.data)}
      onShouldStartLoadWithRequest={({url}) => {
        if (url === 'about:blank' || url === origin+'/') return true
        if (/^(https?:|tel:|mailto:)/i.test(url)) void Linking.openURL(url)
        return false
      }}
      onOpenWindow={({nativeEvent:{targetUrl}}) => {
        if (/^(https?:|tel:|mailto:)/i.test(targetUrl)) void Linking.openURL(targetUrl)
      }}
      onRenderProcessGone={()=>restart(demo)}
      onContentProcessDidTerminate={() => web.current?.reload()}
      keyboardDisplayRequiresUserAction={false} />
    {glassAvailable && chrome.ready && !chrome.modal && dock && <GlassDock dock={dock} choose={index=>
      web.current?.injectJavaScript("document.querySelectorAll('.quick-nav button')["+index+"]?.click();true")
    }/>}
    </View>
  </SafeAreaView>
}
