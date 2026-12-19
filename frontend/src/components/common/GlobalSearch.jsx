/**
 * AOSMM Global Search
 *
 * Provides searchable application navigation.
 * Future versions will include posts and media results.
 */

import { useState } from "react";

import {
    Autocomplete,
    Box,
    TextField,
    Typography,
    InputAdornment,
} from "@mui/material";

import { Search, FileText, Image as ImageIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useSession,isAdmin,adminPaths } from "../../auth/session";
import usePostStore from "../../stores/usePostStore";
import useMediaLibraryStore from "../../stores/useMediaLibraryStore";
import { navigationItems } from "../../constants/navigation";

function GlobalSearch() {
    // React Router navigation function
    const navigate = useNavigate();

    const user=useSession(s=>s.user);
    const posts = usePostStore(s => s.posts);
    const records = useMediaLibraryStore(s => s.records);
    const options = [
        ...navigationItems.filter(item=>item.searchable!==false&&(isAdmin(user)||!adminPaths.has(item.path))).map(item => ({...item,path:item.searchPath||item.path,group:"Pages"})),
        ...posts.map(p=>({title:p.values?.title || "Untitled draft",path:"/manage-posts?postId="+encodeURIComponent(p.id),icon:FileText,group:"Saved posts"})),
        ...records.map(r=>({title:r.displayName || r.name,path:"/media-library?mediaId="+encodeURIComponent(r.id),icon:ImageIcon,group:"Saved media"})),
    ];

    // Current search input
    const [search, setSearch] = useState("");

    // Handle selected search result
    const handleSelect = (_, selectedItem) => {
        if (selectedItem) {
            navigate(selectedItem.path);
            setSearch("");
        }
    };

    return (
        <Autocomplete
            options={options}
            getOptionKey={option => option.path}
            groupBy={option => option.group}
            getOptionLabel={(option) => option.title}
            value={null}
            inputValue={search}
            onInputChange={(_, value) => setSearch(value)}
            onChange={handleSelect}
            clearOnBlur
            openOnFocus
            noOptionsText="No matching saved records or pages"
            forcePopupIcon={false}

            sx={{
                width: {
                    xs: "100%",
                    sm: 280,
                    lg: 360,
                    xl: 410,
                },

                "& .MuiOutlinedInput-root": {
                    minHeight: 43,
                    backgroundColor: "#FFFFFF",
                    borderRadius: "11px",
                    boxShadow:
                        "0 2px 5px rgba(15,23,42,0.04)",
                },
            }}

            // Customize the search input
            renderInput={(params) => {
                // Preserve Autocomplete refs, event handlers and native input attributes.
                const { InputProps, inputProps, slotProps, ...rest } = params;
                const input = slotProps?.input ?? InputProps ?? {};
                const htmlInput = slotProps?.htmlInput ?? inputProps ?? {};
                return (
                    <TextField
                        {...rest}
                        placeholder="Search content, flyers, or posts..."
                        slotProps={{
                            ...slotProps,
                            htmlInput: {
                                ...htmlInput,
                                "aria-label": "Search pages, posts and media",
                            },
                            input: {
                                ...input,
                                startAdornment: (
                                    <>
                                        <InputAdornment position="start">
                                            <Search size={19} color="#344054" />
                                        </InputAdornment>
                                        {input.startAdornment}
                                    </>
                                ),
                            },
                        }}
                    />
                );
            }}

            // Customize each search result
            renderOption={(props, option) => {
                const Icon = option.icon;
                const { key, ...optionProps } = props;

                return (
                    <Box
                        component="li"
                        key={key}
                        {...optionProps}
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1.5,
                        }}
                    >
                        <Icon size={18} />

                        <Typography variant="body2">
                            {option.title}
                        </Typography>
                    </Box>
                );
            }}
        />
    );
}

export default GlobalSearch;
