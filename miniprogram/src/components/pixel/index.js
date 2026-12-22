const PIXEL_GLYPHS = {
  "0": [7, 5, 5, 5, 7],
  "1": [2, 6, 2, 2, 7],
  "2": [7, 1, 7, 4, 7],
  "3": [7, 1, 7, 1, 7],
  "4": [5, 5, 7, 1, 1],
  "5": [7, 4, 7, 1, 7],
  "6": [7, 4, 7, 5, 7],
  "7": [7, 1, 2, 2, 2],
  "8": [7, 5, 7, 5, 7],
  "9": [7, 5, 7, 1, 7],
  "v": { cols: 3, rows: [0, 5, 5, 5, 2] },
  "A": [2, 5, 7, 5, 5],
  "B": [6, 5, 6, 5, 6],
  "C": [3, 4, 4, 4, 3],
  "D": [6, 5, 5, 5, 6],
  "E": [7, 4, 6, 4, 7],
  "F": [7, 4, 6, 4, 4],
  ":": { cols: 1, rows: [0, 1, 0, 1, 0] },
  "/": { cols: 3, rows: [1, 1, 2, 4, 4] },
  ".": { cols: 1, rows: [0, 0, 0, 0, 1] },
  "-": { cols: 3, rows: [0, 0, 7, 0, 0] },
  "%": { cols: 5, rows: [25, 26, 4, 11, 19] },
  " ": { cols: 2, rows: [0, 0, 0, 0, 0] },
  "#": { cols: 5, rows: [10, 31, 10, 31, 10] },
};


Component({
  properties:{value:{type:String,value:'--'},scale:{type:Number,value:3},color:{type:String,value:'#f04e1a'}},
  observers:{'value,scale,color':function(value, scale, color){
    let x=0;const points=[];
    for(const c of String(value).toUpperCase()){
      const shape=PIXEL_GLYPHS[c]||PIXEL_GLYPHS[c.toLowerCase()]||PIXEL_GLYPHS[' '];
      const rows=shape.rows||shape,cols=shape.cols||3;
      rows.forEach((bits,y)=>{for(let i=0;i<cols;i++)if(bits & (1<<(cols-1-i)))points.push({x:(x+i)*scale,y:y*scale});});
      x+=cols+1;
    }
    this.setData({points,width:Math.max(1,x-1)*scale,height:5*scale});
  }}
});
