import Image from "next/image";
import Link from "next/link";

type BrandProps = {
  variant?: "full" | "compact";
  theme?: "light" | "dark";
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
};

export default function Brand({ variant = "full", theme = "light", onClick }: BrandProps) {
  return (
    <Link className={"brand brand-" + variant + " brand-" + theme} href="/" onClick={onClick} aria-label={variant === "full" ? "CVMAKER by xflaup" : "CVMAKER"}>
      <Image className="brand-symbol" src="/brand/icon.svg" alt="" width={40} height={40} />
      <span className="brand-lockup">
        <strong>CVMAKER</strong>
        {variant === "full" && <small>by xflaup</small>}
      </span>
    </Link>
  );
}
