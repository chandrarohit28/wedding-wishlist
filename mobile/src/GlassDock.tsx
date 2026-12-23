import { type ComponentRef, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect'
import { SymbolView } from 'expo-symbols'

export const glassAvailable=Platform.OS==='ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable()
const symbols={
  dashboard:'house',tasks:'checklist',payments:'wallet.pass',guests:'person.2',
  seating:'chair',vendors:'storefront',timeline:'calendar',activity:'clock',all:'line.3.horizontal',
} as const
export type DockState={items:{id:keyof typeof symbols;label:string}[];selected:number;accent:string}

export default function GlassDock({dock,choose}:{dock:DockState;choose:(index:number)=>void}) {
  const row=useRef<ComponentRef<typeof View>>(null)
  const [left,setLeft]=useState(0)
  const [width,setWidth]=useState(0)
  const [reduce,setReduce]=useState(false)
  const [position]=useState(()=>new Animated.Value(0))
  const cell=width/dock.items.length
  useEffect(()=>{
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce)
    const subscriptions=[
      AccessibilityInfo.addEventListener('reduceMotionChanged',setReduce),
    ]
    return ()=>subscriptions.forEach(x=>x.remove())
  },[])
  useEffect(()=>{
    const target=cell*dock.selected
    if(reduce) {position.setValue(target);return}
    const motion=Animated.spring(position,{toValue:target,damping:26,stiffness:260,mass:1,useNativeDriver:true})
    motion.start()
    return ()=>motion.stop()
  },[cell,dock.selected,position,reduce])
  // Keep the dock mounted behind the iOS keyboard. WillHide can be missed
  // when the app is backgrounded or the keyboard is dismissed interactively.
  const indexAt=(x:number)=>Math.min(dock.items.length-1,Math.max(0,(x-left)/cell-.5))
  const pan=PanResponder.create({
    onMoveShouldSetPanResponderCapture:(_,g)=>cell>0 && Math.abs(g.dx)>6 && Math.abs(g.dx)>Math.abs(g.dy),
    onPanResponderGrant:()=>position.stopAnimation(),
    onPanResponderMove:(_,g)=>{
      if(!reduce) position.setValue(cell*indexAt(g.moveX))
    },
    onPanResponderTerminate:()=>position.setValue(cell*dock.selected),
    onPanResponderRelease:(_,g)=>{
      const index=Math.round(indexAt(g.moveX))
      if(index===dock.selected || index===dock.items.length-1) position.setValue(cell*dock.selected)
      choose(index)
    },
  })
  return <GlassView style={styles.glass} glassEffectStyle="regular" colorScheme="light" isInteractive>
    <View ref={row} style={styles.row} {...pan.panHandlers} onLayout={event=>{
      setWidth(event.nativeEvent.layout.width)
      row.current?.measureInWindow(setLeft)
    }}>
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
