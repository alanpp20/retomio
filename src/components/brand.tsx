import Image from "next/image";
export function Brand({ light = false }: { light?: boolean }) {
  return (
    <span className={"brand " + (light ? "brand-light" : "")}>
      <Image
        src={light ? "/brand/retomio-dark.svg" : "/brand/retomio.svg"}
        alt="Retomio"
        width={184}
        height={41}
        priority
        unoptimized
      />
    </span>
  );
}
