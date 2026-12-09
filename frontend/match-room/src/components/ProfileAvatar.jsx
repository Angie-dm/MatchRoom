import Avatar from "./Avatar";

/** Single presentation point for backend-authorized profile image URLs. */
export default function ProfileAvatar({ name, photoViewUrl = "", ...props }) {
  return <Avatar name={name} src={photoViewUrl || ""} {...props} />;
}
