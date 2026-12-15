// Recover disconnected components of the CC0 STL for jaw articulation in the study.
#include <cstdio>
#include <cstdint>
#include <cmath>
#include <vector>
#include <unordered_map>
#include <algorithm>
#include <cassert>
using namespace std;
#pragma pack(push,1)
struct P{float x,y,z;};
struct F{P normal,p[3];uint16_t attr;};
#pragma pack(pop)
uint64_t key(P p){
  return (uint64_t(lround((p.x-2.2)*1.e6))<<40) | (uint64_t(lround((.2-p.y)*1.e6))<<20) | uint64_t(lround(p.z*1.e6));
}
struct Box{uint32_t id=0,count=0;float lo[3]={99,99,99},hi[3]={-99,-99,-99};};
int main(){
  auto f=fopen("studio-skull.stl","rb");
  assert(f&&sizeof(F)==50);fseek(f,80,SEEK_SET);
  uint32_t n;assert(fread(&n,4,1,f)==1&&n==5956608);
  vector<uint32_t> parent;
  auto root=[&](uint32_t i){while(parent[i]!=i)i=parent[i]=parent[parent[i]];return i;};
  vector<uint32_t> row(n);
  unordered_map<uint64_t,uint32_t> verts;verts.reserve(n/2);
  for(unsigned i=0;i<n;i++){
    F t;assert(fread(&t,50,1,f)==1);
    uint32_t a=0;
    for(int j=0;j<3;j++){
      auto v=verts.emplace(key(t.p[j]),(uint32_t)parent.size());
      if(v.second)parent.push_back((uint32_t)parent.size());
      auto b=root(v.first->second);
      if(j==0)a=b;else if(a!=b)parent[b]=a;
    }
    row[i]=a;
  }
  verts.clear();
  unordered_map<int,Box> boxes;
  fseek(f,84,SEEK_SET);
  for(unsigned i=0;i<n;i++){
    F t;assert(fread(&t,50,1,f)==1);
    auto k=root(row[i]);row[i]=k;auto &b=boxes[k];b.id=k;b.count++;
    for(auto p:t.p){
      const float v[3]={(p.x-2.337316f)*100,(p.z-.232342f)*100,(-p.y-.04546f)*100};
      for(int j=0;j<3;j++){b.lo[j]=min(b.lo[j],v[j]);b.hi[j]=max(b.hi[j],v[j]);}
    }
  }
  fclose(f);
  vector<Box> list;for(auto &kv:boxes)list.push_back(kv.second);
  sort(list.begin(),list.end(),[](Box a,Box b){return a.count>b.count;});
  FILE *out=fopen("parts.csv","w");
  fprintf(out,"id,faces,xmin,xmax,ymin,ymax,zmin,zmax\n");
  for(auto b:list)fprintf(out,"%u,%u,%.3f,%.3f,%.3f,%.3f,%.3f,%.3f\n",b.id,b.count,b.lo[0],b.hi[0],b.lo[1],b.hi[1],b.lo[2],b.hi[2]);
  fclose(out);
  out=fopen("parts.bin","wb");assert(fwrite(row.data(),4,n,out)==n);fclose(out);
}
