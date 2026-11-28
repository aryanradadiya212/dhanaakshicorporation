'use strict';
(() => {
  const xy=p=>[p.lat,p.lng];
  const makeCenter=c=>({lat:c.defaultCenter[0],lng:c.defaultCenter[1]});
  const addCanvas=host=>{
    const canvas=document.createElement('div');
    canvas.className='map-engine-canvas';
    host.prepend(canvas);
    return canvas;
  };
  let googleReady;
  let googleAuthFailed=false;
  const authListeners=new Set();
  function loadGoogle(key){
    if(googleReady)return googleReady;
    googleReady=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const url=new URL('https://maps.googleapis.com/maps/api/js');
      url.search=new URLSearchParams({key,v:'weekly',loading:'async',callback:'dcGoogleMapsReady'}).toString();
      const timeout=setTimeout(()=>fail(new Error('Google Maps did not load.')),8500);
      const fail=error=>{clearTimeout(timeout);authListeners.delete(fail);script.remove();reject(error);};
      window.gm_authFailure=()=>{
        googleAuthFailed=true;
        for(const listener of [...authListeners])listener(new Error('Google Maps authorization failed.'));
      };
      authListeners.add(fail);
      window.dcGoogleMapsReady=async()=>{
        try{
          const maps=window.google?.maps;
          if(!maps?.Map&&maps?.importLibrary)await maps.importLibrary('maps');
          if(!maps?.Map||!maps?.OverlayView||googleAuthFailed)throw new Error('Google Maps is unavailable.');
          clearTimeout(timeout);authListeners.delete(fail);resolve(maps);
        }catch(error){fail(error);}
      };
      script.async=true;
      script.src=url.toString();
      script.onerror=()=>fail(new Error('Google Maps could not be loaded.'));
      document.head.append(script);
    });
    return googleReady;
  }
  function waitForTiles(map){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>fail(new Error('Google Maps tiles did not load.')),8500);
      let tiles;
      const cleanup=()=>{clearTimeout(timer);tiles?.remove();authListeners.delete(fail);};
      const fail=error=>{cleanup();reject(error);};
      if(googleAuthFailed){fail(new Error('Google Maps authorization failed.'));return;}
      authListeners.add(fail);
      tiles=map.addListener('tilesloaded',()=>{cleanup();resolve();});
    });
  }
  function leafletMap(canvas,config,errorElement){
    const leaflet=window.L;
    if(!leaflet)throw new Error('OpenStreetMap is unavailable.');
    const center=makeCenter(config);
    const map=leaflet.map(canvas,{scrollWheelZoom:false,zoomControl:true,preferCanvas:true,attributionControl:true});
    map.setView(xy(center),config.defaultZoom);
    const layer=leaflet.featureGroup().addTo(map);
    const tiles=leaflet.tileLayer(config.tileUrl,{attribution:config.attribution,maxZoom:19,updateWhenIdle:true,keepBuffer:1});
    let failures=0;
    tiles.on('tileerror',()=>{if(++failures>=3&&errorElement)errorElement.hidden=false;});
    tiles.on('load',()=>{if(failures<3&&errorElement)errorElement.hidden=true;});
    tiles.addTo(map);
    return {
      provider:'openstreetmap',
      clearPins(){layer.clearLayers();},
      addPin(point,options){
        const size=options.office?38:34;
        const icon=leaflet.divIcon({className:'dc-map-icon',html:options.icon,iconSize:[size,size],iconAnchor:[size/2,size/2],popupAnchor:[0,-18]});
        const marker=leaflet.marker(xy(point),{icon,title:options.title,keyboard:true});
        marker.bindPopup(options.popup,{maxWidth:340});
        if(options.select)marker.on('click',options.select);
        marker.addTo(layer);
        return {open:()=>marker.openPopup()};
      },
      fit(points,maxZoom,padding,animate){
        const bounds=leaflet.latLngBounds(points.map(xy));
        if(bounds.isValid())map.fitBounds(bounds,{padding:[padding,padding],maxZoom,animate});
        else map.setView(xy(center),config.defaultZoom);
      },
      setView(point,zoom,animate){map.setView(xy(point),zoom,{animate});},
      resize(){map.invalidateSize();},
    };
  }
  async function googleMap(canvas,config){
    const maps=await loadGoogle(config.googleKey);
    const center=makeCenter(config);
    const map=new maps.Map(canvas,{
      center,zoom:config.defaultZoom,
      renderingType:maps.RenderingType?.RASTER,
      gestureHandling:'cooperative',mapTypeControl:false,streetViewControl:false,
      fullscreenControl:false,clickableIcons:false,
    });
    try{await waitForTiles(map);}
    catch(error){maps.event.clearInstanceListeners(map);throw error;}
    const info=new maps.InfoWindow({maxWidth:340});
    let markers=[],zoomLimit=null;
    class Marker extends maps.OverlayView {
      constructor(point,options){
        super();
        this.position=new maps.LatLng(point.lat,point.lng);
        this.node=document.createElement('button');
        this.node.type='button';
        this.node.className='dc-google-pin';
        this.node.title=options.title;
        this.node.setAttribute('aria-label',options.title);
        this.node.append(options.icon);
        this.open=()=>{
          info.setContent(options.popup);
          info.setPosition(this.position);
          info.setOptions({pixelOffset:new maps.Size(0,-19)});
          info.open({map,shouldFocus:false});
        };
        this.node.addEventListener('click',()=>{this.open();options.select?.();});
        this.setMap(map);
      }
      onAdd(){
        this.getPanes().overlayMouseTarget.append(this.node);
        maps.OverlayView.preventMapHitsAndGesturesFrom(this.node);
      }
      draw(){
        const p=this.getProjection()?.fromLatLngToDivPixel(this.position);
        if(p){this.node.style.left=p.x+'px';this.node.style.top=p.y+'px';}
      }
      onRemove(){this.node.remove();}
    }
    return {
      provider:'google',
      clearPins(){info.close();markers.forEach(m=>m.setMap(null));markers=[];},
      addPin(point,options){
        const marker=new Marker(point,options);
        markers.push(marker);
        return {open:marker.open};
      },
      fit(points,maxZoom,padding){
        zoomLimit?.remove();
        if(!points.length){map.setCenter(center);map.setZoom(config.defaultZoom);return;}
        if(points.length===1){map.setCenter(points[0]);map.setZoom(maxZoom);return;}
        const bounds=new maps.LatLngBounds();
        points.forEach(point=>bounds.extend({lat:point.lat,lng:point.lng}));
        zoomLimit=maps.event.addListenerOnce(map,'idle',()=>{if(map.getZoom()>maxZoom)map.setZoom(maxZoom);});
        map.fitBounds(bounds,padding);
      },
      setView(point,zoom,animate){
        zoomLimit?.remove();
        const pos={lat:point.lat,lng:point.lng};
        if(animate)map.panTo(pos);else map.setCenter(pos);
        map.setZoom(zoom);
      },
      resize(){maps.event.trigger(map,'resize');},
    };
  }
  async function open(host,config,errorElement){
    let driver=null;
    if(location.protocol!=='file:'){
      let canvas=addCanvas(host);
      if(config.provider==='google'&&config.googleKey){
        try{driver=await googleMap(canvas,config);}
        catch{canvas.remove();canvas=addCanvas(host);}
      }
      if(!driver){
        try{driver=leafletMap(canvas,config,errorElement);}
        catch{canvas.remove();}
      }
    }
    const loading=host.querySelector('.map-loading');
    if(driver){
      host.dataset.mapProvider=driver.provider;
      loading?.remove();
    }else{
      if(loading)loading.textContent=location.protocol==='file:'?'Open the online website to use the interactive map. Location links also open Google Maps.':'Interactive map unavailable. Use the location link or project list.';
      if(errorElement)errorElement.hidden=false;
    }
    return driver;
  }
  window.DCMaps={open};
})();
