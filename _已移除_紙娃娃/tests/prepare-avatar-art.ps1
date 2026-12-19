Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Collections.Generic;
public class AvatarArtClean {
 public static string Clean(string input,string output,int keep) {
  using(var src=new Bitmap(input)) using(var bmp=new Bitmap(src.Width,src.Height,PixelFormat.Format32bppArgb)) {
   using(var g=Graphics.FromImage(bmp)){g.DrawImageUnscaled(src,0,0);}
   int w=bmp.Width,h=bmp.Height,n=w*h;
   var bd=bmp.LockBits(new Rectangle(0,0,w,h),ImageLockMode.ReadWrite,PixelFormat.Format32bppArgb);
   byte[] bytes=new byte[bd.Stride*h];Marshal.Copy(bd.Scan0,bytes,0,bytes.Length);
   int[] labels=new int[n],queue=new int[n];var sizes=new List<int>();sizes.Add(0);int label=0;
   for(int start=0;start<n;start++) {
    if(labels[start]!=0||bytes[(start/w)*bd.Stride+(start%w)*4+3]<16)continue;
    label++;int a=0,b=0;queue[b++]=start;labels[start]=label;
    while(a<b){int at=queue[a++],x=at%w,y=at/w;
     for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){int xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;int j=yy*w+xx;if(labels[j]==0&&bytes[yy*bd.Stride+xx*4+3]>=16){labels[j]=label;queue[b++]=j;}}
    }sizes.Add(b);
   }
   var sorted=new List<int>();for(int i=1;i<sizes.Count;i++)sorted.Add(i);sorted.Sort((a,b)=>sizes[b].CompareTo(sizes[a]));
   var selected=new HashSet<int>();for(int i=0;i<Math.Min(keep,sorted.Count);i++)selected.Add(sorted[i]);
   bool[] mask=new bool[n];int minX=w,minY=h,maxX=0,maxY=0;
   for(int i=0;i<n;i++)if(selected.Contains(labels[i])){int x=i%w,y=i/w;minX=Math.Min(minX,x);minY=Math.Min(minY,y);maxX=Math.Max(maxX,x);maxY=Math.Max(maxY,y);for(int dy=-2;dy<=2;dy++)for(int dx=-2;dx<=2;dx++){int xx=x+dx,yy=y+dy;if(xx>=0&&xx<w&&yy>=0&&yy<h)mask[yy*w+xx]=true;}}
   for(int i=0;i<n;i++)if(!mask[i]){int j=(i/w)*bd.Stride+(i%w)*4;bytes[j]=bytes[j+1]=bytes[j+2]=bytes[j+3]=0;}
   Marshal.Copy(bytes,0,bd.Scan0,bytes.Length);bmp.UnlockBits(bd);bmp.Save(output,ImageFormat.Png);
   return String.Format("{0}: bounds {1},{2}-{3},{4}; components kept {5}",System.IO.Path.GetFileName(output),minX,minY,maxX,maxY,selected.Count);
  }
 }
}
'@
$root=Join-Path $PSScriptRoot '..\assets\avatar'
foreach($entry in @(@('body-female',1),@('body-male',1),@('face-00',1),@('eyes-00',2),@('brows-01',2),@('mouth-00',1),@('back-hair-01',1),@('front-hair-01',1),@('top-01',1),@('shoes-01',2),@('cape-01',1))) {
 [AvatarArtClean]::Clean((Join-Path $root ('source\'+$entry[0]+'.png')),(Join-Path $root ($entry[0]+'.png')),$entry[1])
}

