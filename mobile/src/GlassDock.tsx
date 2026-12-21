import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect'
import { SymbolView } from 'expo-symbols'

export const glassAvailable=Platform.OS==='ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable()
const symbols={
  dashboard:'house',tasks:'checklist',payments:'wallet.pass',guests:'person.2',
  seating:'chair',vendors:'storefront',timeline:'calendar',activity:'clock',all:'line.3.horizontal',
} as const
export type DockState={items:{id:keyof typeof symbols;label:string}[];selected:number;accent:string}

export default function GlassDock({dock,choose}:{dock:DockState;choose:(index:number)=>void}) {
  const [keyboard,setKeyboard]=useState(false)
  const [width,setWidth]=useState(0)
  const reduce=useRef(false)
  const [position]=useState(()=>new Animated.Value(0))
  const cell=width/dock.items.length
  useEffect(()=>{
    void AccessibilityInfo.isReduceMotionEnabled().then(value=>{reduce.current=value})
    const subscriptions=[
      Keyboard.addListener('keyboardWillShow',()=>setKeyboard(true)),
      Keyboard.addListener('keyboardWillHide',()=>setKeyboard(false)),
      AccessibilityInfo.addEventListener('reduceMotionChanged',value=>{reduce.current=value}),
    ]
    return ()=>subscriptions.forEach(x=>x.remove())
  },[])
  useEffect(()=>{
    const target=cell*dock.selected
    if(reduce.current) {position.setValue(target);return}
    const motion=Animated.spring(position,{toValue:target,damping:26,stiffness:260,mass:1,useNativeDriver:true})
    motion.start()
    return ()=>motion.stop()
  },[cell,dock.selected,position])
  if(keyboard) return null
  return <GlassView style={styles.glass} glassEffectStyle="regular" colorScheme="light" isInteractive>
    <View style={styles.row} onLayout={event=>setWidth(event.nativeEvent.layout.width)}>
      <Animated.View pointerEvents="none" style={[styles.indicator,{width:cell,backgroundColor:dock.accent,
        transform:[{translateX:position}]}]}/>
      {dock.items.map(({id,label},i)=>{
        const selected=i===dock.selected
        const color=selected?dock.accent:'#392e29'
        return <Pressable key={id} accessibilityRole="tab" accessibilityState={{selected}}
          accessibilityLabel={label} onPress={()=>choose(i)} style={({pressed})=>[styles.tab,pressed && {opacity:.55}]}>
          <SymbolView name={symbols[id]} size={22} tintColor={color}/>
          <Text adjustsFontSizeToFit minimumFontScale={.76} numberOfLines={1} style={[styles.label,{color}]}>{label}</Text>
        </Pressable>
      })}
    </View>
  </GlassView>
}
const styles=StyleSheet.create({
  glass:{position:'absolute',bottom:6,left:10,right:10,borderRadius:36,padding:5},
  row:{flexDirection:'row',height:56},
  indicator:{position:'absolute',left:0,top:0,height:56,borderRadius:28,opacity:.14},
  tab:{flex:1,alignItems:'center',justifyContent:'center',gap:3},
  label:{fontSize:11,fontWeight:'600',maxWidth:'98%'},
})
